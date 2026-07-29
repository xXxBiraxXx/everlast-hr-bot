import WebSocket from "ws";
import { getRealtimeConnection } from "./azure-realtime-config.js";

const PREVIEW_TIMEOUT_MS = 25000;
const SAMPLE_RATE = 24000;

function pcmToWav(pcmBuffer) {
  const dataLength = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataLength, 40);
  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Kurze Stimmen-Vorschau via Azure Realtime (EU).
 * @param {{ voiceId: string, text: string }} opts
 * @returns {Promise<Buffer>} WAV
 */
export async function synthesizeRealtimeVoicePreview({ voiceId, text }) {
  const conn = getRealtimeConnection();
  const sentence = String(text || "").trim();
  if (!sentence) throw new Error("text required");

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(conn.url, { headers: conn.headers });
    const chunks = [];
    let sessionReady = false;
    let responseStarted = false;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch (_) {}
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch (_) {}
      if (!chunks.length) {
        fail(new Error("Keine Audiodaten empfangen"));
        return;
      }
      resolve(pcmToWav(Buffer.concat(chunks)));
    };

    const timer = setTimeout(() => fail(new Error("Stimmen-Vorschau Timeout")), PREVIEW_TIMEOUT_MS);

    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          type: "session.update",
          session: {
            type: "realtime",
            instructions:
              'Du gibst eine Stimmen-Vorschau. Sprich NUR den vorgegebenen Satz — kein „Gern", kein „Hier ist der Satz", keine Anführungszeichen, keine Erklärung.',
            output_modalities: ["audio"],
            audio: {
              output: {
                voice: voiceId,
                format: { type: "audio/pcm", rate: SAMPLE_RATE },
              },
            },
          },
        })
      );
    });

    ws.on("message", (raw) => {
      let evt;
      try {
        evt = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (evt.type === "session.updated" && !sessionReady) {
        sessionReady = true;
        ws.send(
          JSON.stringify({
            type: "response.create",
            response: {
              output_modalities: ["audio"],
              instructions: `Sprich den Bewerber direkt an. Gesprochene Ausgabe = NUR dieser Satz, ohne Einleitung:\n\n${sentence}`,
            },
          })
        );
        return;
      }

      if (evt.type === "response.created") {
        responseStarted = true;
      }

      if (evt.type === "response.output_audio.delta" && evt.delta) {
        chunks.push(Buffer.from(evt.delta, "base64"));
      }

      if (evt.type === "response.done" && responseStarted) {
        succeed();
      }

      if (evt.type === "error") {
        fail(new Error(evt.error?.message || evt.message || "Realtime-Fehler"));
      }
    });

    ws.on("error", () => fail(new Error("Realtime-Verbindung fehlgeschlagen")));
    ws.on("close", () => {
      if (!settled && chunks.length) succeed();
      else if (!settled) fail(new Error("Verbindung geschlossen"));
    });
  });
}

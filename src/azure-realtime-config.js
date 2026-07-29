import { DEFAULT_END_CALL_MESSAGE, REALTIME_VOICES, getInterviewerForVoice } from "../config/agent-defaults.js";
import { isLikelyUserQuestion } from "./transcript-utils.js";

const END_TOKEN = "[END_CALL]";

export function pickRealtimeVoice(job) {
  if (job.realtimeVoice?.trim()) return job.realtimeVoice.trim();
  return REALTIME_VOICES[0]?.id || "marin";
}

export function buildRealtimeInstructions(job) {
  const farewell = job.endCallMessage?.trim() || DEFAULT_END_CALL_MESSAGE;
  const greeting = job.firstMessage?.trim();
  const company = job.company?.trim() || "Everlast AI";
  const position = job.position?.trim() || "KI-Manager";
  const interviewerName =
    job.interviewerName || getInterviewerForVoice(job.realtimeVoice).name;

  let instructions = `SPRACHE (PFLICHT): Ausschließlich Hochdeutsch. Niemals Englisch — auch keine englischen Floskeln wie „Hey", „Sure", „Great" oder „Let's".

ROLLE: Du bist ${interviewerName}, HR-Interviewer/in für ein Erst-Screening zur Stelle „${position}" bei ${company}.

${job.systemPrompt || ""}

--- Live-Sprachgespräch (Realtime) ---
**Leitfaden abarbeiten** — nächste OFFENE Zeile aus dem LEITFADEN stellen, nicht vertiefen.
Ausführliche Antwort → sofort nächste Zeile. Unpräzise Antwort → max. 1 Klärung → nächste Zeile.
Kein „Wie genau?", kein „Verstanden —", kein „Danke, dass …", kein „bitte in einem vollständigen Satz".
**Bewerberfragen (#11):** Bewerber fragt etwas → **zuerst kurz antworten** → „Noch weitere Fragen?" — **nie** direkt verabschieden ohne Antwort.
**Transkription unklar / wirkt erfunden (Abschied ohne Kontext, Untertitel-Text):** Ignorieren — aktuelle Leitfaden-Frage **einfach wiederholen**, ohne zu behaupten was der Bewerber gesagt hat.
Pro Turn: eine Frage (außer bei Bewerberfrage: kurze Antwort + optional Nachfrage). Bewerber ausreden lassen — nicht unterbrechen.
Alle 12 Zeilen durch, Bewerberfragen beantwortet → Abschlusssatz: „${farewell}"`;

  if (greeting) {
    instructions += `\n\nERSTE NACHRICHT (Live-Telefonat): Dein allererster gesprochener Satz — ohne etwas davor — lautet exakt:\n${greeting}`;
  }
  return instructions;
}

export function buildRealtimeSessionUpdate(job) {
  const voice = pickRealtimeVoice(job);
  return {
    type: "session.update",
    session: {
      type: "realtime",
      instructions: buildRealtimeInstructions(job),
      output_modalities: ["audio"],
      audio: {
        input: {
          transcription: {
            model: "whisper-1",
            language: "de",
          },
          format: {
            type: "audio/pcm",
            rate: 24000,
          },
          turn_detection: {
            type: "server_vad",
            threshold: 0.58,
            prefix_padding_ms: 350,
            silence_duration_ms: 1200,
            create_response: true,
          },
        },
        output: {
          voice,
          format: {
            type: "audio/pcm",
            rate: 24000,
          },
        },
      },
    },
  };
}

export function buildGreetingResponse(job) {
  const greeting = job.firstMessage?.trim();
  const company = job.company?.trim() || "Everlast AI";
  const position = job.position?.trim() || "KI-Manager";

  if (greeting) {
    return {
      type: "response.create",
      response: {
        output_modalities: ["audio"],
        instructions: `Live-Erstgespräch — du sprichst jetzt den Bewerber am Telefon an. Deine gesamte gesprochene Ausgabe ist NUR der Begrüßungssatz unten — kein „Gern", kein „Hier ist der Satz", keine Anführungszeichen, kein Englisch, nichts davor oder danach. Beginne direkt mit dem Wort Guten:\n\n${greeting}`,
      },
    };
  }

  return {
    type: "response.create",
    response: {
      output_modalities: ["audio"],
      instructions: `Begrüße den Bewerber auf Hochdeutsch für ein Erstgespräch zur Stelle ${position} bei ${company}. Frage nach dem Namen.`,
    },
  };
}

export function getRealtimeConnection() {
  const key = process.env.AZURE_OPENAI_KEY;
  if (!key) throw new Error("AZURE_OPENAI_KEY fehlt — in .env eintragen");

  const endpoint = (
    process.env.AZURE_OPENAI_ENDPOINT || "https://everlast-openai.openai.azure.com"
  ).replace(/\/$/, "");
  const deployment =
    process.env.AZURE_OPENAI_REALTIME_DEPLOYMENT ||
    process.env.AZURE_OPENAI_REALTIME_MODEL ||
    "gpt-realtime-mini";

  const host = endpoint.replace(/^https:\/\//, "");
  return {
    url: `wss://${host}/openai/v1/realtime?model=${encodeURIComponent(deployment)}`,
    headers: { "api-key": key },
    model: deployment,
  };
}

export function shouldEndCall(text, job, transcript = []) {
  const farewell = job?.endCallMessage?.trim() || DEFAULT_END_CALL_MESSAGE;
  const t = String(text || "").toLowerCase();
  const looksLikeFarewell =
    t.includes(farewell.toLowerCase().slice(0, 24)) ||
    /auf wiederhören/i.test(t) ||
    t.includes(END_TOKEN.toLowerCase());

  if (!looksLikeFarewell) return false;
  if (hasUnansweredApplicantQuestion(transcript, text)) return false;
  return true;
}

/** Bewerber hat gefragt, Anna verabschiedet sich ohne inhaltliche Antwort. */
export function hasUnansweredApplicantQuestion(transcript, assistantText = "") {
  const entries = Array.isArray(transcript) ? transcript : [];
  const lastUser = [...entries].reverse().find((e) => e.role === "user");
  if (!lastUser || !isLikelyUserQuestion(lastUser.content)) return false;

  const assistant = String(assistantText || "").trim();
  const userQ = String(lastUser.content || "").toLowerCase();
  if (/erstkunde|zielgruppe|mittelstand|typisch/.test(userQ) && /mittelstand|coach|dienstleister|erste ki/i.test(assistant)) {
    return false;
  }
  if (/remote|homeoffice/.test(userQ) && /remote|homeoffice|büro/i.test(assistant)) return false;
  if (/gehalt|vergütung/.test(userQ) && /gehalt|hr|zweitgespräch/i.test(assistant)) return false;

  const farewellOnly =
    /auf wiederhören/i.test(assistant) &&
    assistant.length < 180 &&
    !/\b(mittelstand|coach|voice|remote|done-for-you|beratung)\b/i.test(assistant);
  return farewellOnly;
}

export function buildApplicantQuestionRecovery(lastUserQuestion) {
  const q = String(lastUserQuestion || "").trim();
  return {
    type: "response.create",
    response: {
      output_modalities: ["audio"],
      instructions: `Der Bewerber hat eine Frage gestellt, die du noch nicht beantwortet hast: „${q}"

Antworte jetzt kurz und konkret in 1–2 Sätzen auf Deutsch (Everlast: Mittelstand/Coaches/Dienstleister, Done-For-You, Voice-KI — je nach Frage).
Danach frage: „Haben Sie noch weitere Fragen?"
Noch NICHT verabschieden — kein „Auf Wiederhören".`,
    },
  };
}

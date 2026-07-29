import WebSocket, { WebSocketServer } from "ws";
import {
  buildGreetingResponse,
  buildRealtimeSessionUpdate,
  buildApplicantQuestionRecovery,
  getRealtimeConnection,
  hasUnansweredApplicantQuestion,
  shouldEndCall,
} from "./azure-realtime-config.js";
import { isLikelyPhantomTranscript } from "./transcript-filter.js";

const REALTIME_RETRY_MAX = 4;
const REALTIME_RETRY_BASE_MS = 8000;
const REALTIME_CONNECT_GAP_MS = 1200;

let realtimeConnectChain = Promise.resolve();
let lastRealtimeConnectAt = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function friendlyRealtimeError(err, statusCode) {
  if (statusCode === 429 || /429|rate limit|too many/i.test(String(err?.message || ""))) {
    return "Azure Realtime ist vorübergehend ausgelastet (Rate Limit). Bitte 1–2 Minuten warten und erneut auf „Gespräch starten“ klicken.";
  }
  return err?.message || "Verbindung zu Azure Realtime fehlgeschlagen.";
}

function enqueueRealtimeConnect(label, fn) {
  const run = async () => {
    const gap = REALTIME_CONNECT_GAP_MS - (Date.now() - lastRealtimeConnectAt);
    if (gap > 0) await sleep(gap);
    lastRealtimeConnectAt = Date.now();
    return fn();
  };
  const task = realtimeConnectChain.then(run, run);
  realtimeConnectChain = task.catch((err) => {
    console.warn(`[realtime-connect] ${label}:`, err.message);
  });
  return task;
}

/**
 * WebSocket-Proxy: Browser ↔ Server ↔ Azure/OpenAI Realtime API.
 * @param {{ loadJob: (jobId: string) => object | undefined, path?: string }} opts
 */
export function createAzureRealtimeWebSocket(opts) {
  const path = opts.path || "/agent/realtime-ws";
  const wss = new WebSocketServer({ noServer: true });

  wss.on("connection", (clientWs) => {
    let upstream = null;
    let job = null;
    let sessionReady = false;
    let greetingSent = false;
    let allowUserAudio = false;
    let responseInProgress = false;
    let recoveryPending = false;
    const transcript = [];

    const sendClient = (obj) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(obj));
      }
    };

    const recentAssistantLines = () =>
      transcript.filter((e) => e.role === "assistant").slice(-3).map((e) => e.content);

    const clearUpstreamAudio = () => {
      if (upstream?.readyState === WebSocket.OPEN) {
        try {
          upstream.send(JSON.stringify({ type: "input_audio_buffer.clear" }));
          if (responseInProgress) {
            upstream.send(JSON.stringify({ type: "response.cancel" }));
          }
        } catch (_) {}
      }
    };

    const pushTranscript = (role, text) => {
      const trimmed = String(text || "").trim();
      if (!trimmed) return false;

      if (role === "user" && isLikelyPhantomTranscript(trimmed, { assistantRecent: recentAssistantLines() })) {
        clearUpstreamAudio();
        return false;
      }

      const last = transcript[transcript.length - 1];
      if (last?.role === role && last.content === trimmed) return false;
      transcript.push({ role, content: trimmed });
      sendClient({ type: "transcript", role, text: trimmed });
      if (role === "assistant") {
        if (hasUnansweredApplicantQuestion(transcript, trimmed) && !recoveryPending) {
          recoveryPending = true;
          const lastUser = [...transcript].reverse().find((e) => e.role === "user");
          setTimeout(() => {
            if (upstream?.readyState === WebSocket.OPEN && lastUser) {
              upstream.send(JSON.stringify(buildApplicantQuestionRecovery(lastUser.content)));
            }
            recoveryPending = false;
          }, 400);
        } else if (shouldEndCall(trimmed, job, transcript)) {
          sendClient({ type: "end_call" });
        }
      }
      return true;
    };

    const closeAll = (reason) => {
      if (reason) sendClient({ type: "error", message: reason });
      try {
        upstream?.close();
      } catch (_) {}
      upstream = null;
      sessionReady = false;
    };

    const handleUpstreamMessage = (raw) => {
      let evt;
      try {
        evt = JSON.parse(raw.toString());
      } catch {
        return;
      }

      sendClient({ type: "realtime_event", event: evt });

      switch (evt.type) {
        case "session.created":
          break;

        case "session.updated":
          if (!sessionReady) {
            sessionReady = true;
            sendClient({
              type: "ready",
              region: "eu",
            });
            if (!greetingSent) {
              greetingSent = true;
              upstream.send(JSON.stringify(buildGreetingResponse(job)));
            }
          }
          break;

        case "input_audio_buffer.speech_started":
          sendClient({ type: "state", state: "listen" });
          break;

        case "input_audio_buffer.speech_stopped":
        case "response.created":
          responseInProgress = true;
          sendClient({ type: "state", state: "connecting" });
          break;

        case "response.output_audio.delta": {
          const delta = evt.delta;
          if (delta) {
            sendClient({ type: "audio", delta });
            sendClient({ type: "state", state: "speak" });
          }
          break;
        }

        case "response.output_audio_transcript.delta":
          if (evt.delta) {
            sendClient({ type: "assistant_delta", text: evt.delta });
          }
          break;

        case "response.output_audio_transcript.done":
          pushTranscript("assistant", evt.transcript);
          if (!allowUserAudio && greetingSent) {
            allowUserAudio = true;
            sendClient({ type: "mic_enabled" });
          }
          break;

        case "conversation.item.input_audio_transcription.completed":
          pushTranscript("user", evt.transcript);
          break;

        case "response.done":
          responseInProgress = false;
          if (!allowUserAudio) {
            allowUserAudio = true;
            sendClient({ type: "mic_enabled" });
          }
          sendClient({ type: "state", state: "listen" });
          break;

        case "error":
          sendClient({
            type: "error",
            message: evt.error?.message || evt.message || "Realtime-Fehler",
          });
          break;

        default:
          break;
      }
    };

    let connectAttempt = 0;
    let connecting = false;

    const connectUpstream = () => {
      if (connecting) return;
      connecting = true;
      connectAttempt += 1;

      enqueueRealtimeConnect("realtime-ws", () => {
        return new Promise((resolve) => {
          let conn;
          try {
            conn = getRealtimeConnection();
          } catch (e) {
            connecting = false;
            sendClient({ type: "error", message: e.message });
            resolve();
            return;
          }

          let settled = false;
          const ws = new WebSocket(conn.url, { headers: conn.headers });

          const scheduleRetry = (waitMs) => {
            if (connectAttempt > REALTIME_RETRY_MAX) {
              connecting = false;
              sendClient({
                type: "error",
                message: friendlyRealtimeError(null, 429),
              });
              resolve();
              return;
            }
            sendClient({
              type: "status",
              message: `Azure ausgelastet — erneuter Versuch in ${Math.round(waitMs / 1000)} Sekunden…`,
            });
            setTimeout(() => {
              connecting = false;
              connectUpstream();
              resolve();
            }, waitMs);
          };

          ws.on("unexpected-response", (_req, res) => {
            settled = true;
            try {
              ws.terminate();
            } catch (_) {}
            if (res.statusCode === 429 && connectAttempt <= REALTIME_RETRY_MAX) {
              const retryAfter = Number(res.headers["retry-after"]);
              const wait =
                retryAfter > 0
                  ? Math.min(retryAfter * 1000, 60_000)
                  : REALTIME_RETRY_BASE_MS * connectAttempt;
              scheduleRetry(wait);
            } else {
              connecting = false;
              sendClient({ type: "error", message: friendlyRealtimeError(null, res.statusCode) });
              resolve();
            }
          });

          ws.on("open", () => {
            if (settled) return;
            connecting = false;
            connectAttempt = 0;
            upstream = ws;
            upstream.send(JSON.stringify(buildRealtimeSessionUpdate(job)));
            upstream.on("message", handleUpstreamMessage);
            upstream.on("close", (code, reasonBuf) => {
              const reason = reasonBuf?.toString?.() || "";
              if (clientWs.readyState === WebSocket.OPEN) {
                sendClient({ type: "closed", code, reason, transcript });
              }
            });
            upstream.on("error", (err) => {
              sendClient({ type: "error", message: friendlyRealtimeError(err) });
            });
            resolve();
          });

          ws.on("error", (err) => {
            if (settled) return;
            settled = true;
            if (/429|rate limit|too many/i.test(err.message || "") && connectAttempt <= REALTIME_RETRY_MAX) {
              scheduleRetry(REALTIME_RETRY_BASE_MS * connectAttempt);
              return;
            }
            connecting = false;
            sendClient({ type: "error", message: friendlyRealtimeError(err) });
            resolve();
          });
        });
      }).catch((err) => {
        connecting = false;
        sendClient({ type: "error", message: friendlyRealtimeError(err) });
      });
    };

    clientWs.on("message", (data, isBinary) => {
      if (isBinary) {
        if (!upstream || upstream.readyState !== WebSocket.OPEN || !sessionReady || !allowUserAudio) return;
        const b64 = Buffer.from(data).toString("base64");
        upstream.send(JSON.stringify({ type: "input_audio_buffer.append", audio: b64 }));
        return;
      }

      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        sendClient({ type: "error", message: "Ungültige Nachricht" });
        return;
      }

      if (msg.type === "start") {
        if (!msg.jobId) {
          sendClient({ type: "error", message: "jobId fehlt" });
          return;
        }
        Promise.resolve(opts.loadJob(msg.jobId))
          .then((loaded) => {
            job = loaded;
            if (!job) {
              sendClient({ type: "error", message: "Job nicht gefunden" });
              return;
            }
            connectUpstream();
          })
          .catch((err) => {
            sendClient({ type: "error", message: err.message || "Job laden fehlgeschlagen" });
          });
        return;
      }

      if (msg.type === "input_audio") {
        if (!upstream || upstream.readyState !== WebSocket.OPEN || !sessionReady) return;
        upstream.send(
          JSON.stringify({ type: "input_audio_buffer.append", audio: msg.audio || "" })
        );
        return;
      }

      if (msg.type === "stop") {
        closeAll();
        sendClient({ type: "stopped", transcript });
        try {
          clientWs.close();
        } catch (_) {}
      }
    });

    clientWs.on("close", () => {
      try {
        upstream?.close();
      } catch (_) {}
    });

    clientWs.on("error", () => closeAll());
  });

  return { path, wss };
}

import "dotenv/config";
import { createServer } from "http";
import express from "express";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";
import { synthesizeRealtimeVoicePreview } from "./voice-preview.js";
import { getInterviewerForVoice } from "../config/agent-defaults.js";
import { sendToSlack } from "./slack-notifier.js";
import { buildApplicantRecord } from "./applicant-record.js";
import { buildJob, jobFieldsForStorage } from "./job-config.js";
import { buildNewVariantPayload, mergeVariantUpdate } from "../config/demo-jobs.js";
import { analyzeInterview, buildAnalysisPrompt } from "./agent-engine.js";
import { dedupeTranscript } from "./transcript-utils.js";
import { createAzureRealtimeWebSocket } from "./azure-realtime-ws.js";
import { buildRealtimeInstructions } from "./azure-realtime-config.js";
import { attachWebSocketRoutes } from "./ws-router.js";
import { DEFAULT_JOB_ID } from "./default-job.js";
import {
  seedJobs,
  loadJobsMap,
  readJobRecords,
  writeJobRecords,
  listApplicants,
  saveApplicant,
  deleteApplicant,
} from "./storage.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const PORT = process.env.PORT || 3000;
const CONFIG_FRONTEND_URL = process.env.FRONTEND_URL || "";

const app = express();

app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.header("Access-Control-Allow-Origin", origin || "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, ngrok-skip-browser-warning");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "8mb" }));

app.use(["/jobs", "/applicants", "/agent", "/health", "/voice-preview"], (_req, res, next) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  next();
});

await seedJobs();

function requestBaseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const host = req.get("host");
  if (!host) return `http://localhost:${PORT}`;
  const forwarded = req.get("x-forwarded-proto");
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = forwarded || (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}

app.get("/js/config.js", (req, res) => {
  const host = req.get("host") || "";
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const apiUrl = requestBaseUrl(req);
  const frontendUrl = CONFIG_FRONTEND_URL || apiUrl;
  res.type("js").send(`window.APP_CONFIG = {
  apiUrl: "${apiUrl}",
  frontendUrl: "${frontendUrl}",
  localMode: ${isLocal ? "true" : "false"}
};`);
});

if (!process.env.JOBS_TABLE) {
  app.use(express.static(join(ROOT, "public")));
}

app.get("/health", (_req, res) =>
  res.json({ status: "ok", mode: "realtime-eu", storage: process.env.JOBS_TABLE ? "dynamodb" : "local" })
);

app.get("/jobs", async (_req, res) => {
  const jobs = Object.values(await loadJobsMap()).sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  res.json({ jobs });
});

app.get("/jobs/:id", async (req, res) => {
  const job = (await loadJobsMap())[req.params.id];
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.json({ job });
});

app.get("/prompts", async (req, res) => {
  const jobId = req.query.jobId?.trim() || DEFAULT_JOB_ID;
  const job = (await loadJobsMap())[jobId];
  if (!job) return res.status(404).json({ error: "Job not found" });

  const sampleTranscript = [
    {
      role: "assistant",
      content: job.firstMessage || "Guten Tag, ich bin Anna. Ich führe heute Ihr Erstgespräch für die Stelle KI-Manager. Wie ist Ihr Name?",
    },
    { role: "user", content: "[Name des Bewerbers]" },
    { role: "assistant", content: "[Weitere Interviewfragen …]" },
    { role: "user", content: "[Antworten des Bewerbers …]" },
  ];

  res.json({
    jobId,
    jobTitle: job.title,
    position: job.position,
    company: job.company,
    interviewerName: job.interviewerName,
    realtimeVoice: job.realtimeVoice,
    models: {
      live: process.env.AZURE_OPENAI_REALTIME_DEPLOYMENT || "gpt-realtime-mini",
      liveRegion: "Azure OpenAI · Sweden Central (EU)",
      analysis: process.env.AZURE_OPENAI_DEPLOYMENT || "gpt-5.4-mini",
      analysisRegion: "Azure OpenAI · Sweden Central (EU)",
    },
    sources: [
      { file: "config/agent-defaults.js", role: "Interview-Ablauf, Stimmen, Block-Steuerung" },
      { file: "config/everlast-context.js", role: "Firmen- & Stellenkontext KI-Manager" },
      { file: "config/interview-guide.js", role: "Leitfaden — Pflichtfragen aus Stellenbeschreibung" },
      { file: "config/job-questions.js", role: "Block-Themen (Referenz)" },
      { file: "src/azure-realtime-config.js", role: "Realtime-Live-Regeln (Sprache, Wiederholen, Turn-Taking)" },
      { file: "config/analysis-schema.json", role: "JSON-Schema Bewerberprotokoll" },
      { file: "src/agent-engine.js", role: "Post-Call-Analyse-Prompt" },
    ],
    live: {
      firstMessage: job.firstMessage,
      endCallMessage: job.endCallMessage,
      coreSystemPrompt: job.systemPrompt,
      fullInstructions: buildRealtimeInstructions(job),
    },
    analysis: {
      promptTemplate: buildAnalysisPrompt(job, sampleTranscript, "[Gesprächsdauer in Sekunden]"),
    },
  });
});

app.put("/jobs/:id", async (req, res) => {
  try {
    const jobId = req.params.id;
    const jobs = await readJobRecords();
    const existing = jobs[jobId];
    if (!existing) return res.status(404).json({ error: "Job not found" });
    const merged = mergeVariantUpdate(existing, req.body);
    const job = buildJob(merged, jobId);
    jobs[jobId] = jobFieldsForStorage(job, merged);
    await writeJobRecords(jobs);
    res.json({ job });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post("/jobs", async (req, res) => {
  try {
    const jobId = randomUUID().slice(0, 8);
    const payload = buildNewVariantPayload(req.body);
    const job = buildJob(payload, jobId);
    const jobs = await readJobRecords();
    jobs[jobId] = jobFieldsForStorage(job, payload);
    await writeJobRecords(jobs);
    res.status(201).json({ job });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete("/jobs/:id", async (req, res) => {
  const jobs = await readJobRecords();
  if (!jobs[req.params.id]) return res.status(404).json({ error: "Not found" });
  if (jobs[req.params.id].isDefault) {
    return res.status(403).json({ error: "Standard-Variante kann nicht gelöscht werden." });
  }
  delete jobs[req.params.id];
  await writeJobRecords(jobs);
  res.json({ ok: true });
});

app.get("/applicants", async (_req, res) => {
  res.json({ applicants: await listApplicants() });
});

app.delete("/applicants/:id", async (req, res) => {
  if (!(await deleteApplicant(req.params.id))) {
    return res.status(404).json({ error: "Not found" });
  }
  res.json({ ok: true });
});

app.post("/voice-preview", async (req, res) => {
  try {
    const voice = req.body.realtimeVoice?.trim() || req.body.voice?.trim() || "marin";
    const { name } = getInterviewerForVoice(voice);
    const text =
      req.body.text?.trim() ||
      `Guten Tag, ich bin ${name} von Everlast AI. Schön, dass Sie sich bewerben.`;
    const wav = await synthesizeRealtimeVoicePreview({ voiceId: voice, text });
    res.setHeader("Content-Type", "audio/wav");
    res.send(wav);
  } catch (e) {
    console.error("[voice-preview]", e.message);
    res.status(500).json({ error: e.message || "Stimmen-Vorschau fehlgeschlagen" });
  }
});

app.post("/agent/finish", async (req, res) => {
  try {
    const { jobId, transcript, durationSeconds, callId: providedCallId, sessionId } = req.body;
    if (!jobId) return res.status(400).json({ error: "jobId required" });
    const job = (await loadJobsMap())[jobId];
    if (!job) return res.status(404).json({ error: "Job not found" });

    const cleanTranscript = dedupeTranscript(transcript || []);

    const analysis = await analyzeInterview({
      job,
      transcript: cleanTranscript,
      durationSeconds,
    });

    const interviewerName =
      job.interviewerName || getInterviewerForVoice(job.realtimeVoice).name;
    const transcriptText = cleanTranscript
      .map((m) => `${m.role === "assistant" ? interviewerName : "Bewerber"}: ${m.content}`)
      .join("\n");

    const record = buildApplicantRecord({
      call: {
        id: providedCallId || sessionId || `call-${Date.now()}`,
        duration: durationSeconds,
        endedReason: "assistant-ended-call",
        metadata: { jobId },
      },
      analysis,
      artifact: { transcript: transcriptText },
      endedReason: "assistant-ended-call",
      transcript: cleanTranscript,
    });

    await saveApplicant(record);
    console.log("[agent/finish] applicant saved:", record.callId);

    let slackSent = false;
    if (process.env.SLACK_WEBHOOK_URL) {
      try {
        await sendToSlack(process.env.SLACK_WEBHOOK_URL, record.slackPayload);
        slackSent = true;
        console.log("[agent/finish] slack sent:", record.callId);
      } catch (slackErr) {
        console.error("[agent/finish] slack failed:", slackErr.message);
      }
    } else {
      console.warn("[agent/finish] SLACK_WEBHOOK_URL not set — skipping Slack");
    }

    res.json({ ok: true, callId: record.callId, slackSent });
  } catch (e) {
    console.error("[agent/finish]", e);
    res.status(500).json({ error: e.message });
  }
});

const server = createServer(app);
const realtimeRoute = createAzureRealtimeWebSocket({
  loadJob: async (jobId) => (await loadJobsMap())[jobId],
});
attachWebSocketRoutes(server, [realtimeRoute]);

server.listen(PORT, () => {
  console.log(`\n🚀 FirstCall server (Realtime EU)`);
  console.log(`   Port:      ${PORT}`);
  console.log(`   Realtime:  /agent/realtime-ws`);
  console.log(`   Slack:     ${process.env.SLACK_WEBHOOK_URL ? "configured" : "NOT SET — .env prüfen"}\n`);
});

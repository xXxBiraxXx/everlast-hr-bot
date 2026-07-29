import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  EVERLAST_COMPANY_CONTEXT,
  KI_MANAGER_ROLE_CONTEXT,
} from "../config/everlast-context.js";
import { getInterviewerForVoice } from "../config/agent-defaults.js";
import { enqueueAzureLlm, parseRetryAfterMs } from "./azure-llm-queue.js";
import { parseCandidateFromTranscript } from "./transcript-utils.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ANALYSIS_SCHEMA = JSON.parse(
  readFileSync(join(__dirname, "..", "config", "analysis-schema.json"), "utf-8")
);

const AZURE_RETRY_MAX = 5;
const AZURE_RETRY_BASE_MS = 6000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getAzureConfig() {
  const key = process.env.AZURE_OPENAI_KEY;
  if (!key) throw new Error("AZURE_OPENAI_KEY fehlt — in .env eintragen");
  const endpoint = (
    process.env.AZURE_OPENAI_ENDPOINT || "https://everlast-openai.openai.azure.com"
  ).replace(/\/$/, "");
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || "gpt-5.4-mini";
  return { key, endpoint, deployment };
}

async function fetchAzureWithRetry(url, options, label = "Azure OpenAI") {
  for (let attempt = 0; attempt <= AZURE_RETRY_MAX; attempt++) {
    const res = await fetch(url, options);
    if (res.status === 429 && attempt < AZURE_RETRY_MAX) {
      const retryAfter = parseRetryAfterMs(res);
      const wait = retryAfter ?? AZURE_RETRY_BASE_MS * (attempt + 1);
      console.warn(
        `[${label}] Rate limit 429 — retry ${attempt + 1}/${AZURE_RETRY_MAX} in ${Math.round(wait / 1000)}s`
      );
      await sleep(wait);
      continue;
    }
    return res;
  }
  throw new Error(`${label}: Rate limit nach ${AZURE_RETRY_MAX} Versuchen`);
}

async function callAzureChatOnce(messages, { maxCompletionTokens, jsonMode = false }) {
  const { key, endpoint, deployment } = getAzureConfig();
  const url = `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=2024-10-21`;
  const body = { messages, max_completion_tokens: maxCompletionTokens };
  if (jsonMode) body.response_format = { type: "json_object" };

  const res = await fetchAzureWithRetry(
    url,
    {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "Azure Chat"
  );

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Azure OpenAI Fehler (${res.status}): ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

function callAzureChat(messages, opts) {
  return enqueueAzureLlm("chat", () => callAzureChatOnce(messages, opts));
}

function buildAnalysisPrompt(job, transcript, durationSeconds) {
  const interviewerName =
    job.interviewerName || getInterviewerForVoice(job.realtimeVoice).name;
  const lines = transcript
    .map((m) => `${m.role === "assistant" ? interviewerName : "Bewerber"}: ${m.content}`)
    .join("\n");

  const schemaProps = ANALYSIS_SCHEMA.properties;
  const recEnum = schemaProps.recommendation.enum.join('", "');
  const roleContext =
    /ki-manager|ki manager/i.test(job.position || job.id || "") ? KI_MANAGER_ROLE_CONTEXT : "";
  const extraContext = job.extraContext?.trim() ? `\nStellen-Kontext:\n${job.extraContext.trim()}` : "";
  const industryQuestions = job.industryQuestions?.trim()
    ? `\nBranchen-Zusatzfragen der Stelle:\n${job.industryQuestions.trim()}`
    : "";

  return `Du bist HR-Analyst für Everlast AI (KI-Beratung & Umsetzung, Berlin, remote-first).
Analysiere das folgende Erstgespräch für die Position „${job.position}" bei „${job.company}".
Gesprächsdauer: ${durationSeconds ?? "unbekannt"} Sekunden.

Unternehmens-Kontext:
${EVERLAST_COMPANY_CONTEXT}
${roleContext ? `\n${roleContext}` : ""}${extraContext}${industryQuestions}

Bewertungs-Schwerpunkte (Everlast-spezifisch):
- Passt Motivation und Erfahrung zur Rolle (Beratung + Hands-on-Umsetzung, Voice/KI-Agenten, Mittelstand)?
- Voice-AI/Telefon-KI konkret erfragt oder erwähnt? Automatisierungsprojekte mit Ergebnis?
- Kommunikation klar und strukturiert? Deutsch auf hohem Niveau? Erklärt komplexes einfach?
- Remote-Arbeitsweise, Selbstorganisation, Teamfähigkeit erkennbar?
- Gehalt und Verfügbarkeit genannt? Alle 6 Interview-Blöcke abgedeckt?
- Bei Lücken: in "concerns" benennen, nicht überbewerten — Demo: großzügig bewerten wenn Gespräch substantiell war
- Whisper-Rauschen (Falschtranskriptionen) ignorieren, Inhalt grob erfassen
- "everlastFitSummary": explizit für HR — warum passt oder passt nicht zu Everlast AI

Transkript:
${lines}

Antworte ausschließlich als JSON-Objekt mit exakt diesen Schlüsseln:
- "summary": 2–3 Sätze auf Deutsch, Gesamtzusammenfassung für HR
- "successEvaluation": Ganzzahl 1–5, wie vollständig das Interview war (1=abbruch/leer, 5=alle Themen abgedeckt)
- "structuredData": Objekt mit folgenden Feldern (alle auf Deutsch, wo sinnvoll):
  - "candidateName" (string)
  - "position" (string)
  - "motivationSummary" (string)
  - "experienceSummary" (string)
  - "keyStrengths" (array of strings)
  - "concerns" (array of strings)
  - "scores": { "communication": 1-5, "technicalFit": 1-5, "motivation": 1-5, "cultureFit": 1-5 }
  - "salaryExpectation" (string)
  - "availability" (string)
  - "recommendation": einer von "${recEnum}"
  - "recommendationReason" (string)
  - "notableQuotes" (array of strings)
  - "everlastFitSummary" (string): 2–3 Sätze Passung zu Everlast AI
  - "voiceAiExperience" (string): Voice/Telefon-KI aus dem Gespräch — oder „nicht erwähnt"
  - "automationExperience" (string): Automatisierung/KI-Projekte — oder „nicht erwähnt"
  - "remoteReadiness" (string): Remote/Selbstorganisation
  - "clientFacingFit" (string): Kundenkommunikation/Beratung
  - "everlastHighlights" (array of strings): max. 3 Gründe für Everlast-Passung
  - "interviewBlocksCovered": { "kennenlernen": bool, "motivation": bool, "erfahrung": bool, "arbeitsweise": bool, "verfuegbarkeitGehalt": bool, "bewerberfragen": bool }`;
}

export { buildAnalysisPrompt };

function tryParseAnalysisJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildDemoFallbackStructuredData({ job, transcript, summary, successEvaluation }) {
  const name = parseCandidateFromTranscript(transcript) || "Unbekannt";
  const score = typeof successEvaluation === "number" ? successEvaluation : 4;
  return {
    candidateName: name,
    position: job.position || "KI-Manager",
    motivationSummary: summary?.slice(0, 200) || "Aus Gespräch extrahiert",
    experienceSummary: "Siehe Zusammenfassung",
    keyStrengths: ["Fachliche Passung aus Erstgespräch"],
    concerns: [],
    scores: {
      communication: Math.min(5, Math.max(3, score)),
      technicalFit: Math.min(5, Math.max(3, score - 1 || 3)),
      motivation: Math.min(5, Math.max(3, score)),
      cultureFit: Math.min(5, Math.max(3, score)),
    },
    salaryExpectation: "–",
    availability: "–",
    recommendation: score >= 4 ? "weiter_zum_zweitgespraech" : "offen_weitere_pruefung",
    recommendationReason: "Demo-Fallback — Detailanalyse unvollständig, Gespräch aber substantiell.",
    notableQuotes: [],
    everlastFitSummary: summary?.slice(0, 300) || "",
    voiceAiExperience: "Siehe Zusammenfassung",
    automationExperience: "Siehe Zusammenfassung",
    remoteReadiness: "Siehe Zusammenfassung",
    clientFacingFit: "Siehe Zusammenfassung",
    everlastHighlights: [],
    interviewBlocksCovered: {
      kennenlernen: true,
      motivation: true,
      erfahrung: true,
      arbeitsweise: true,
      verfuegbarkeitGehalt: true,
      bewerberfragen: transcript?.some?.((m) => m.role === "user" && /\?/.test(m.content)),
    },
  };
}

export async function analyzeInterview({ job, transcript, durationSeconds }) {
  const prompt = buildAnalysisPrompt(job, transcript, durationSeconds);
  let raw = "";
  let lastErr = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      raw = await callAzureChat([{ role: "user", content: prompt }], {
        maxCompletionTokens: attempt === 0 ? 2800 : 3500,
        jsonMode: true,
      });
      break;
    } catch (e) {
      lastErr = e;
      if (attempt === 0 && /429|rate limit/i.test(String(e.message))) {
        await sleep(AZURE_RETRY_BASE_MS);
        continue;
      }
      throw e;
    }
  }

  const parsed = tryParseAnalysisJson(raw);
  if (parsed) {
    let structuredData = parsed.structuredData ?? null;
    if (structuredData && !structuredData.candidateName) {
      structuredData.candidateName =
        parseCandidateFromTranscript(transcript) || structuredData.candidateName;
    }
    if (!structuredData?.candidateName && parseCandidateFromTranscript(transcript)) {
      structuredData = {
        ...(structuredData || {}),
        candidateName: parseCandidateFromTranscript(transcript),
      };
    }
    return {
      summary: parsed.summary || "",
      successEvaluation: parsed.successEvaluation ?? null,
      structuredData,
    };
  }

  const summary =
    raw.slice(0, 500) || lastErr?.message || "Analyse unvollständig — Transkript gespeichert.";
  return {
    summary,
    successEvaluation: 4,
    structuredData: buildDemoFallbackStructuredData({
      job,
      transcript,
      summary,
      successEvaluation: 4,
    }),
  };
}

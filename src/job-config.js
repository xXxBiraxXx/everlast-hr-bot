import {
  DEFAULT_SYSTEM_PROMPT,
  DEFAULT_END_CALL_MESSAGE,
  DEFAULT_COMPANY,
  DEFAULT_LOCATION,
  DEFAULT_MAX_DURATION_SECONDS,
  DEFAULT_REALTIME_VOICE,
  REALTIME_VOICES,
  buildCoreSystemPrompt,
  buildDefaultFirstMessage,
  getInterviewerForVoice,
} from "../config/agent-defaults.js";
import { formatInterviewGuide } from "../config/interview-guide.js";

export { DEFAULT_SYSTEM_PROMPT, REALTIME_VOICES };

function numOrDefault(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function jobFieldsForStorage(job, sourceBody = {}) {
  return {
    jobId: job.jobId,
    title: job.title,
    company: job.company,
    position: job.position,
    location: job.location,
    endCallMessage: job.endCallMessage,
    realtimeVoice: job.realtimeVoice,
    maxDurationSeconds: job.maxDurationSeconds,
    extraContext: job.extraContext,
    industryQuestions: job.industryQuestions,
    createdAt: job.createdAt,
    isDefault: job.isDefault,
  };
}

/** Name, Begrüßung und System-Prompt an gewählte Stimme anpassen */
export function syncInterviewerVoice(job) {
  const realtimeVoice = job.realtimeVoice?.trim() || DEFAULT_REALTIME_VOICE;
  const { name: interviewerName } = getInterviewerForVoice(realtimeVoice);
  const company = job.company?.trim() || DEFAULT_COMPANY;
  const position = job.position?.trim() || "KI-Manager";
  const location = job.location?.trim() || DEFAULT_LOCATION;

  const contextBlock = `\n\nKontext:\n- Unternehmen: ${company}\n- Stelle: ${position}\n- Standort: ${location}`;
  const extra = job.extraContext?.trim() ? `\n- Zusatz: ${job.extraContext.trim()}` : "";
  const guideBlock = formatInterviewGuide();

  job.realtimeVoice = realtimeVoice;
  job.interviewerName = interviewerName;
  job.firstMessage = buildDefaultFirstMessage({
    company,
    position,
    interviewerName,
    extended: /ki-manager/i.test(position),
  });
  job.systemPrompt = `${buildCoreSystemPrompt(interviewerName)}${contextBlock}${extra}${guideBlock}`;
  return job;
}

export function buildJob(body, jobId) {
  const title = body.title?.trim();
  const position = body.position?.trim();
  if (!title || !position) throw new Error("title and position required");

  const company = body.company?.trim() || DEFAULT_COMPANY;
  const location = body.location?.trim() || DEFAULT_LOCATION;
  const realtimeVoice = body.realtimeVoice?.trim() || DEFAULT_REALTIME_VOICE;
  const maxDurationSeconds = numOrDefault(body.maxDurationSeconds, DEFAULT_MAX_DURATION_SECONDS);
  const industryRaw = body.industryQuestions?.trim() || "";

  const job = {
    jobId,
    title,
    company,
    position,
    location,
    endCallMessage: body.endCallMessage?.trim() || DEFAULT_END_CALL_MESSAGE,
    realtimeVoice,
    maxDurationSeconds,
    extraContext: body.extraContext?.trim() || "",
    industryQuestions: industryRaw,
    createdAt: body.createdAt || new Date().toISOString(),
    isDefault: body.isDefault,
  };

  syncInterviewerVoice(job);
  return job;
}

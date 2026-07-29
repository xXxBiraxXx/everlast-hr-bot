import { buildSlackPayload } from "./slack-notifier.js";
import { parseCandidateFromSummary } from "./call-completion.js";
import { parseCandidateFromTranscript } from "./transcript-utils.js";

const RECOMMENDATION_LABELS = {
  weiter_zum_zweitgespraech: "Weiter zum 2. Gespräch",
  ablehnung: "Ablehnung",
  offen_weitere_pruefung: "Offen / weitere Prüfung",
};

export function getRecommendationLabel(key) {
  if (!key) return "–";
  return RECOMMENDATION_LABELS[key] || key;
}

export function buildApplicantRecord({ call, analysis, artifact, endedReason, recording, transcript }) {
  const structuredData = analysis?.structuredData;
  const reason = endedReason || call?.endedReason;
  const slackPayload = buildSlackPayload({
    call,
    analysis,
    structuredData,
    endedReason: reason,
    transcript,
  });

  const candidateName =
    structuredData?.candidateName ||
    parseCandidateFromTranscript(transcript) ||
    parseCandidateFromSummary(analysis?.summary) ||
    "Unbekannt";

  const jobId =
    call?.assistantOverrides?.metadata?.jobId ||
    call?.metadata?.jobId ||
    call?.assistantOverrides?.variableValues?.jobId;

  return {
    callId: call?.id || `unknown-${Date.now()}`,
    createdAt: new Date().toISOString(),
    candidateName,
    position: structuredData?.position || "–",
    recommendation: structuredData?.recommendation || null,
    recommendationLabel: getRecommendationLabel(structuredData?.recommendation),
    summary: analysis?.summary || "",
    durationSeconds: call?.duration || null,
    endedReason: reason || null,
    successEvaluation: analysis?.successEvaluation ?? null,
    structuredData: structuredData || null,
    slackPayload,
    slackText: slackPayload.text || "",
    transcriptLength: artifact?.transcript?.length || 0,
    jobId: jobId || null,
    recordingKey: recording?.key || null,
    recordingUrl: recording?.url || null,
    recordingStorage: recording?.storage || null,
    batchTranscript: recording?.batchTranscript || "",
  };
}

/** Strukturiertes Protokoll vollständig extrahiert? */
export function hasStructuredProtocol(structuredData) {
  const data = structuredData || {};
  const hasScores =
    data.scores &&
    typeof data.scores.communication === "number" &&
    data.scores.communication > 0;
  const hasRecommendation = Boolean(data.recommendation);
  const hasName = Boolean(data.candidateName && data.candidateName !== "Unbekannt");
  return hasRecommendation && hasScores && hasName;
}

/** Abgeschlossenes Interview vs. technischer Abbruch */
export function isInterviewComplete(endedReason, structuredData) {
  if (!endedReason || String(endedReason).includes("error") || String(endedReason).includes("pipeline")) {
    return false;
  }
  return hasStructuredProtocol(structuredData);
}

export function isCallFinishedNormally(endedReason) {
  if (!endedReason) return false;
  const r = String(endedReason);
  return r.includes("customer-ended") || r.includes("assistant-ended") || r.includes("end-call");
}

export function parseCandidateFromSummary(summary) {
  if (!summary) return null;
  const m =
    summary.match(/^([A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)\s+wirkt/i) ||
    summary.match(/Gespräch mit\s+([A-ZÄÖÜ][a-zäöüß]+)/i) ||
    summary.match(/Interview mit\s+([A-ZÄÖÜ][a-zäöüß]+)/i) ||
    summary.match(/Kandidat(?:en)?\s+([A-ZÄÖÜ][a-zäöüß]+)/i);
  return m?.[1] || null;
}

export function getEndedReasonLabel(endedReason) {
  if (!endedReason) return "unbekannt";
  if (String(endedReason).includes("pipeline-error-azure-openai")) return "Azure LLM Fehler";
  if (String(endedReason).includes("pipeline")) return "Pipeline-Fehler";
  if (String(endedReason).includes("daily")) return "WebRTC-Verbindung abgebrochen";
  return endedReason;
}

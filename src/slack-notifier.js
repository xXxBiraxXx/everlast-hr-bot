import {
  isInterviewComplete,
  isCallFinishedNormally,
  hasStructuredProtocol,
  parseCandidateFromSummary,
  getEndedReasonLabel,
} from "./call-completion.js";
import { parseCandidateFromTranscript } from "./transcript-utils.js";

const RECOMMENDATION_LABELS = {
  weiter_zum_zweitgespraech: "✅ Weiter zum 2. Gespräch",
  ablehnung: "❌ Ablehnung",
  offen_weitere_pruefung: "🟡 Offen / weitere Prüfung",
};

function scoreBar(score) {
  const filled = "●".repeat(Math.round(score));
  const empty = "○".repeat(5 - Math.round(score));
  return `${filled}${empty} (${score}/5)`;
}

export function formatIncompleteSlackMessage({ call, analysis, endedReason }) {
  const callId = call?.id || "unbekannt";
  const summary = analysis?.summary || "Interview wurde vorzeitig beendet.";
  const name = analysis?.structuredData?.candidateName || "Unbekannt";
  return {
    text: `⚠️ Interview unvollständig: ${name}`,
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "⚠️ Interview unvollständig", emoji: true },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Kandidat:* ${name}\n*Grund:* ${getEndedReasonLabel(endedReason)}\n*Hinweis:* Kein vollständiges Protokoll — Bewerber bitte erneut einladen.\n\n${summary}`,
        },
      },
      {
        type: "context",
        elements: [{ type: "mrkdwn", text: `Call-ID: \`${callId}\`` }],
      },
    ],
  };
}

export function formatSummarySlackMessage({ call, analysis, transcript }) {
  const summary = analysis?.summary || "Keine Zusammenfassung.";
  const callId = call?.id || "unbekannt";
  const duration = call?.duration ? `${Math.round(call.duration / 60)} Min.` : "–";
  const name =
    analysis?.structuredData?.candidateName ||
    parseCandidateFromTranscript(transcript) ||
    parseCandidateFromSummary(summary) ||
    "Unbekannt";
  const success = analysis?.successEvaluation;

  return {
    text: `📋 Interview abgeschlossen: ${name}`,
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "📋 Interview abgeschlossen", emoji: true },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Kandidat:*\n${name}` },
          { type: "mrkdwn", text: `*Dauer:*\n${duration}` },
          { type: "mrkdwn", text: `*Interview-Score:*\n${success != null ? `${success}/5` : "–"}` },
        ],
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Zusammenfassung:*\n${summary}\n\n_Hinweis: Strukturiertes Detail-Protokoll konnte nicht vollständig extrahiert werden — Kurzfassung für HR._`,
        },
      },
      {
        type: "context",
        elements: [{ type: "mrkdwn", text: `Call-ID: \`${callId}\` | Generiert von FirstCall Interview Agent` }],
      },
    ],
  };
}

export function formatSlackMessage({ call, analysis, structuredData }) {
  const data = structuredData || analysis?.structuredData || {};
  const summary = analysis?.summary || "Keine Zusammenfassung verfügbar.";
  const callId = call?.id || "unbekannt";
  const duration = call?.duration ? `${Math.round(call.duration / 60)} Min.` : "–";

  const recommendation = RECOMMENDATION_LABELS[data.recommendation] || data.recommendation || "–";
  const scores = data.scores || {};
  const hasScores = typeof scores.communication === "number" && scores.communication > 0;

  const strengths = (data.keyStrengths || []).map((s) => `• ${s}`).join("\n") || "–";
  const concerns = (data.concerns || []).map((c) => `• ${c}`).join("\n") || "Keine";

  const everlastHighlights = (data.everlastHighlights || []).map((h) => `• ${h}`).join("\n") || "";

  const coveredBlocks = data.interviewBlocksCovered || {};
  const blockLine = [
    coveredBlocks.kennenlernen != null ? `Kennenlernen ${coveredBlocks.kennenlernen ? "✓" : "–"}` : "",
    coveredBlocks.motivation != null ? `Motivation ${coveredBlocks.motivation ? "✓" : "–"}` : "",
    coveredBlocks.erfahrung != null ? `Erfahrung ${coveredBlocks.erfahrung ? "✓" : "–"}` : "",
    coveredBlocks.arbeitsweise != null ? `Arbeitsweise ${coveredBlocks.arbeitsweise ? "✓" : "–"}` : "",
    coveredBlocks.verfuegbarkeitGehalt != null ? `Verfügbarkeit/Gehalt ${coveredBlocks.verfuegbarkeitGehalt ? "✓" : "–"}` : "",
    coveredBlocks.bewerberfragen != null ? `Bewerberfragen ${coveredBlocks.bewerberfragen ? "✓" : "–"}` : "",
  ].filter(Boolean).join(" · ");

  const slackBlocks = [
    {
      type: "header",
      text: { type: "plain_text", text: "📋 Neues Bewerberprotokoll", emoji: true },
    },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*Kandidat:*\n${data.candidateName || "Unbekannt"}` },
        { type: "mrkdwn", text: `*Position:*\n${data.position || "–"}` },
        { type: "mrkdwn", text: `*Empfehlung:*\n${recommendation}` },
        { type: "mrkdwn", text: `*Dauer:*\n${duration}` },
      ],
    },
    {
      type: "section",
      text: { type: "mrkdwn", text: `*Zusammenfassung:*\n${summary}` },
    },
  ];

  if (data.everlastFitSummary) {
    slackBlocks.push({
      type: "section",
      text: { type: "mrkdwn", text: `*Everlast-Passung:*\n${data.everlastFitSummary}` },
    });
  }

  if (blockLine) {
    slackBlocks.push({
      type: "context",
      elements: [{ type: "mrkdwn", text: `*Blöcke:* ${blockLine}` }],
    });
  }

  if (hasScores) {
    slackBlocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: [
          "*Bewertung:*",
          `Kommunikation: ${scoreBar(scores.communication ?? 0)}`,
          `Fachliche Passung: ${scoreBar(scores.technicalFit ?? 0)}`,
          `Motivation: ${scoreBar(scores.motivation ?? 0)}`,
          `Kulturfit: ${scoreBar(scores.cultureFit ?? 0)}`,
        ].join("\n"),
      },
    });
  }

  const everlastDetails = [
    data.voiceAiExperience ? `*Voice-AI:* ${data.voiceAiExperience}` : "",
    data.automationExperience ? `*Automatisierung:* ${data.automationExperience}` : "",
    data.remoteReadiness ? `*Remote:* ${data.remoteReadiness}` : "",
    data.clientFacingFit ? `*Kunden/Beratung:* ${data.clientFacingFit}` : "",
  ].filter(Boolean).join("\n");

  if (everlastDetails) {
    slackBlocks.push({
      type: "section",
      text: { type: "mrkdwn", text: everlastDetails },
    });
  }

  slackBlocks.push(
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*Verfügbarkeit:*\n${data.availability || "–"}` },
        { type: "mrkdwn", text: `*Gehaltsvorstellung:*\n${data.salaryExpectation || "–"}` },
      ],
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Stärken:*\n${strengths}\n\n*Bedenken:*\n${concerns}${everlastHighlights ? `\n\n*Everlast-Highlights:*\n${everlastHighlights}` : ""}`,
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Begründung:*\n${data.recommendationReason || "–"}`,
      },
    },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `Call-ID: \`${callId}\` | Generiert von FirstCall Interview Agent` }],
    }
  );

  return {
    text: `Neues Bewerberprotokoll: ${data.candidateName || "Unbekannt"} – ${recommendation}`,
    blocks: slackBlocks,
  };
}

export function buildSlackPayload({ call, analysis, structuredData, endedReason, transcript }) {
  const data = structuredData || analysis?.structuredData;
  const reason = endedReason || call?.endedReason;

  if (isInterviewComplete(reason, data)) {
    return formatSlackMessage({ call, analysis, structuredData: data });
  }

  if (isCallFinishedNormally(reason) && analysis?.summary && !hasStructuredProtocol(data)) {
    return formatSummarySlackMessage({ call, analysis, transcript });
  }

  return formatIncompleteSlackMessage({ call, analysis, endedReason: reason });
}

export async function sendToSlack(webhookUrl, payload) {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Slack webhook failed (${response.status}): ${body}`);
  }
}

import { DEFAULT_JOB_BODY } from "../src/default-job.js";

export const VARIANT_EDITABLE_FIELDS = ["realtimeVoice"];

export function pickVariantUpdates(body) {
  const out = {};
  for (const key of VARIANT_EDITABLE_FIELDS) {
    if (body[key] !== undefined && body[key] !== "") out[key] = body[key];
  }
  return out;
}

export function buildNewVariantPayload(body) {
  return { ...DEFAULT_JOB_BODY, ...pickVariantUpdates(body) };
}

import { syncInterviewerVoice } from "../src/job-config.js";

export function mergeVariantUpdate(existing, body) {
  const updates = pickVariantUpdates(body);
  const merged = {
    ...existing,
    ...updates,
    jobId: existing.jobId,
    title: existing.title,
    position: existing.position,
    company: existing.company,
    location: existing.location,
    endCallMessage: existing.endCallMessage,
    extraContext: existing.extraContext,
    industryQuestions: existing.industryQuestions,
    createdAt: existing.createdAt,
    isDefault: existing.isDefault,
  };
  if (updates.realtimeVoice) {
    syncInterviewerVoice(merged);
  }
  return merged;
}

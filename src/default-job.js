import { buildJob, jobFieldsForStorage, syncInterviewerVoice } from "./job-config.js";
import { buildKiManagerExtraContext } from "../config/everlast-context.js";
import { DEFAULT_KI_MANAGER_INDUSTRY_QUESTIONS } from "../config/job-questions.js";

export const DEFAULT_JOB_ID = "ki-manager";

export const DEFAULT_JOB_BODY = {
  title: "KI-Manager - Vollzeit (m/w/d)",
  position: "KI-Manager",
  company: "Everlast AI",
  location: "Remote / Hybrid · EU",
  extraContext: buildKiManagerExtraContext(),
  industryQuestions: DEFAULT_KI_MANAGER_INDUSTRY_QUESTIONS,
};

export function createDefaultJob() {
  const job = buildJob(
    { ...DEFAULT_JOB_BODY, realtimeVoice: "marin" },
    DEFAULT_JOB_ID
  );
  job.isDefault = true;
  return job;
}

export function ensureDefaultJob(jobs) {
  if (!jobs[DEFAULT_JOB_ID]) {
    jobs[DEFAULT_JOB_ID] = jobFieldsForStorage(createDefaultJob(), {});
  }
  const stored = jobs[DEFAULT_JOB_ID];
  if (!stored.realtimeVoice) stored.realtimeVoice = "marin";
  stored.extraContext = buildKiManagerExtraContext();
  stored.industryQuestions = DEFAULT_KI_MANAGER_INDUSTRY_QUESTIONS;
  syncInterviewerVoice(stored);
  return jobs;
}

export function migrateJobFields(job) {
  if (!job.realtimeVoice) job.realtimeVoice = "marin";
  syncInterviewerVoice(job);
  return job;
}

/** Entfernt veraltete Jobs und normalisiert Felder. */
export function ensureDemoJobs(jobs) {
  delete jobs["ki-manager-us"];
  ensureDefaultJob(jobs);
  for (const stored of Object.values(jobs)) migrateJobFields(stored);
  return jobs;
}

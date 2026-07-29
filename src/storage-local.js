import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildJob } from "./job-config.js";
import { ensureDemoJobs, ensureDefaultJob } from "./default-job.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const JOBS_FILE = join(ROOT, "data", "jobs.json");
const APPLICANTS_FILE = join(ROOT, "data", "applicants.json");

function readJobsRaw() {
  if (!existsSync(JOBS_FILE)) return {};
  return JSON.parse(readFileSync(JOBS_FILE, "utf-8"));
}

function saveJobsFile(jobs) {
  mkdirSync(dirname(JOBS_FILE), { recursive: true });
  writeFileSync(JOBS_FILE, JSON.stringify(jobs, null, 2));
}

export async function seedJobs() {
  const jobs = readJobsRaw();
  const before = JSON.stringify(jobs);
  ensureDemoJobs(jobs);
  if (JSON.stringify(jobs) !== before) saveJobsFile(jobs);
}

export async function loadJobsMap() {
  const raw = ensureDemoJobs({ ...readJobsRaw() });
  return Object.fromEntries(
    Object.entries(raw).map(([id, stored]) => [id, buildJob(stored, id)])
  );
}

export async function readJobRecords() {
  return ensureDemoJobs({ ...readJobsRaw() });
}

export async function writeJobRecords(jobs) {
  saveJobsFile(jobs);
}

export async function listApplicants() {
  if (!existsSync(APPLICANTS_FILE)) return [];
  const all = JSON.parse(readFileSync(APPLICANTS_FILE, "utf-8"));
  return Object.values(all).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function saveApplicant(record) {
  const all = existsSync(APPLICANTS_FILE)
    ? JSON.parse(readFileSync(APPLICANTS_FILE, "utf-8"))
    : {};
  all[record.callId] = record;
  mkdirSync(dirname(APPLICANTS_FILE), { recursive: true });
  writeFileSync(APPLICANTS_FILE, JSON.stringify(all, null, 2));
}

export async function deleteApplicant(callId) {
  if (!existsSync(APPLICANTS_FILE)) return false;
  const all = JSON.parse(readFileSync(APPLICANTS_FILE, "utf-8"));
  if (!all[callId]) return false;
  delete all[callId];
  writeFileSync(APPLICANTS_FILE, JSON.stringify(all, null, 2));
  return true;
}

export async function ensureDefaultJobRecord() {
  const jobs = readJobsRaw();
  ensureDefaultJob(jobs);
  saveJobsFile(jobs);
}

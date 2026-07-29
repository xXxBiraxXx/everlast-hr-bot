import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  GetCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";
import { buildJob, jobFieldsForStorage } from "./job-config.js";
import { createDefaultJob, DEFAULT_JOB_ID } from "./default-job.js";
import { ensureDemoJobs } from "./default-job.js";

const jobsTable = process.env.JOBS_TABLE;
const protocolsTable = process.env.PROTOCOLS_TABLE;

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export async function seedJobs() {
  await ensureDefaultJobRecord();
}

export async function ensureDefaultJobRecord() {
  const res = await doc.send(new GetCommand({ TableName: jobsTable, Key: { jobId: DEFAULT_JOB_ID } }));
  if (res.Item) return;
  const job = createDefaultJob();
  await doc.send(new PutCommand({ TableName: jobsTable, Item: jobFieldsForStorage(job, {}) }));
}

export async function loadJobsMap() {
  await ensureDefaultJobRecord();
  const res = await doc.send(new ScanCommand({ TableName: jobsTable }));
  const items = res.Items || [];
  const raw = Object.fromEntries(items.map((item) => [item.jobId, item]));
  ensureDemoJobs(raw);
  return Object.fromEntries(
    Object.entries(raw).map(([id, stored]) => [id, buildJob(stored, id)])
  );
}

export async function readJobRecords() {
  await ensureDefaultJobRecord();
  const res = await doc.send(new ScanCommand({ TableName: jobsTable }));
  const raw = Object.fromEntries((res.Items || []).map((item) => [item.jobId, item]));
  return ensureDemoJobs(raw);
}

export async function writeJobRecords(jobs) {
  for (const item of Object.values(jobs)) {
    await doc.send(new PutCommand({ TableName: jobsTable, Item: item }));
  }
}

export async function listApplicants() {
  if (!protocolsTable) return [];
  const res = await doc.send(new ScanCommand({ TableName: protocolsTable }));
  return (res.Items || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function saveApplicant(record) {
  if (!protocolsTable) return;
  await doc.send(new PutCommand({ TableName: protocolsTable, Item: record }));
}

export async function deleteApplicant(callId) {
  if (!protocolsTable) return false;
  await doc.send(new DeleteCommand({ TableName: protocolsTable, Key: { callId } }));
  return true;
}

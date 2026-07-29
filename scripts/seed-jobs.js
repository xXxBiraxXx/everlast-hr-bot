import "dotenv/config";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const API =
  process.env.API_URL ||
  process.env.SEED_API_URL ||
  "https://ckojxb6p07.execute-api.eu-central-1.amazonaws.com";

const jobs = JSON.parse(readFileSync(join(__dirname, "../data/jobs.json"), "utf-8"));

const REMOVED_JOB_IDS = ["ki-manager-eu"];

for (const [jobId, stored] of Object.entries(jobs)) {
  const body = { ...stored };
  delete body.jobId;
  delete body.createdAt;

  const existing = await fetch(`${API}/jobs/${jobId}`);
  const method = existing.ok ? "PUT" : "POST";
  const url = method === "PUT" ? `${API}/jobs/${jobId}` : `${API}/jobs`;
  if (method === "POST") body.jobId = jobId;

  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    console.error(`❌ ${jobId}:`, await res.text());
    process.exitCode = 1;
    continue;
  }
  console.log(`✅ ${jobId} (${method})`);
}

for (const jobId of REMOVED_JOB_IDS) {
  const res = await fetch(`${API}/jobs/${jobId}`, { method: "DELETE" });
  if (res.ok) console.log(`🗑️ ${jobId} entfernt`);
}

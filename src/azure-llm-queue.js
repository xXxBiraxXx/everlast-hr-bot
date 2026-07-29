const MIN_GAP_MS = 80;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chain = Promise.resolve();
let lastCallAt = 0;

/** Serialisiert alle Azure-OpenAI-Calls — verhindert parallele Requests (429). */
export function enqueueAzureLlm(label, fn) {
  const run = async () => {
    const gap = MIN_GAP_MS - (Date.now() - lastCallAt);
    if (gap > 0) await sleep(gap);
    lastCallAt = Date.now();
    return fn();
  };
  const task = chain.then(run, run);
  chain = task.catch((err) => {
    console.warn(`[azure-queue] ${label}:`, err.message);
  });
  return task;
}

export function parseRetryAfterMs(res) {
  const header = res.headers?.get?.("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (!Number.isNaN(seconds) && seconds > 0) return Math.min(seconds * 1000, 60_000);
  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.min(Math.max(date - Date.now(), 1000), 60_000);
  return null;
}

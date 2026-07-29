/** Bekannte Whisper-Halluzinationen bei Stille, Rauschen oder Echo (v. a. DE/YouTube-Muster) */

const HALLUCINATION_PATTERNS = [
  /bis zum nächsten mal/i,
  /bis bald/i,
  /auf wiedersehen/i,
  /auf wiederhören/i,
  /danke fürs zuschauen/i,
  /vielen dank fürs zuschauen/i,
  /untertitel (der|von|am)/i,
  /amara\.org/i,
  /vielen dank für's zuschauen/i,
  /thanks for watching/i,
  /subtitles by/i,
  /^\s*[.\-…,]+\s*$/,
  /^\s*(äh+|hm+|mhm+|mm+)\s*$/i,
];

/** Zu kurz / offensichtlich kein Name — oft Rauschen */
const MIN_USER_CHARS = 2;

export function isLikelyPhantomTranscript(text, { assistantRecent = [] } = {}) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (t.length < MIN_USER_CHARS) return true;

  for (const re of HALLUCINATION_PATTERNS) {
    if (re.test(t)) return true;
  }

  // Echo: fast identisch mit letzter Assistenten-Zeile
  const lower = t.toLowerCase();
  for (const line of assistantRecent) {
    const a = String(line || "").trim().toLowerCase();
    if (!a || a.length < 12) continue;
    if (lower === a) return true;
    if (a.includes(lower) && lower.length > 10) return true;
    if (lower.includes(a.slice(0, 24)) && a.length > 20) return true;
  }

  return false;
}

export function normalizeUserTranscript(text) {
  return String(text || "").trim();
}

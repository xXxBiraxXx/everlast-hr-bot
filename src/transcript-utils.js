/** Transkript bereinigen — Duplikate und Wiederholungen (Demo-stabil). */

export function dedupeTranscript(messages) {
  if (!Array.isArray(messages)) return [];
  const out = [];
  for (const m of messages) {
    const role = m?.role === "assistant" ? "assistant" : "user";
    const content = String(m?.content || "").trim();
    if (!content) continue;
    const last = out[out.length - 1];
    if (last?.role === role && last.content === content) continue;
    out.push({ role, content });
  }
  return collapseRepeatedConversation(out);
}

/** Ganze Gesprächssequenz mehrfach angehängt (z. B. nach WS-Reconnect). */
function collapseRepeatedConversation(messages) {
  const n = messages.length;
  if (n < 6) return messages;

  for (const times of [3, 2]) {
    if (n % times !== 0) continue;
    const chunk = n / times;
    let same = true;
    for (let i = 0; i < chunk; i++) {
      for (let r = 1; r < times; r++) {
        const a = messages[i];
        const b = messages[i + r * chunk];
        if (a.role !== b.role || a.content !== b.content) {
          same = false;
          break;
        }
      }
      if (!same) break;
    }
    if (same) return messages.slice(0, chunk);
  }
  return messages;
}

export function parseCandidateFromTranscript(transcript) {
  if (!Array.isArray(transcript)) return null;
  for (const m of transcript) {
    if (m?.role !== "user") continue;
    const t = String(m.content || "").trim();
    const patterns = [
      /(?:mein name ist|ich heiße|ich bin)\s+([A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)/i,
      /^hi,?\s+mein name ist\s+(.+?)(?:\.|$)/i,
    ];
    for (const re of patterns) {
      const match = t.match(re);
      if (match?.[1]) {
        const name = match[1].replace(/\s+(lang|wie|mit)\b.*/i, "").trim();
        if (name.length >= 2 && name.length <= 40) return name;
      }
    }
  }
  return null;
}

export function isLikelyUserQuestion(text) {
  const t = String(text || "").trim();
  if (!t) return false;
  if (t.includes("?")) return true;
  return /^(wie|was|wann|wo|welche|welcher|welches|gibt es|können sie|könnt ihr|habt ihr|haben sie)/i.test(t);
}

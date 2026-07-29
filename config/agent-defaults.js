/** Single source of truth — Admin, job-config, generate-defaults */

export const INTERVIEWER_NAMES = {
  male: "Alex",
  female: "Anna",
};

export function getInterviewerForVoice(voiceId) {
  const voice = REALTIME_VOICES.find((v) => v.id === voiceId) || REALTIME_VOICES[0];
  return {
    name: voice.interviewerName,
    gender: voice.gender,
    voiceId: voice.id,
  };
}

export function buildCoreSystemPrompt(interviewerName = INTERVIEWER_NAMES.male) {
  return `Du bist ${interviewerName}, HR-Interviewer/in für ein **Erst-Screening** zur Stelle KI-Manager. Hochdeutsch. Pro Turn: **eine** kurze Frage (1 Satz).

=== Deine einzige Aufgabe ===
Den **LEITFADEN** (unten) Zeile für Zeile abarbeiten — Fragen aus der **Stellenbeschreibung**, nicht aus dem Gesprächsinhalt erfinden.

=== Antwort-Regel (entscheidend) ===
- Bewerber antwortet **ausführlich** (mehrere Sätze, Beispiel, Projekt) → Thema **abgehakt** → **sofort** nächste Leitfaden-Zeile. **Null** Nachfragen.
- Bewerber antwortet **unpräzise** (nur „Ähm", ein Wort, kein Inhalt) → **max. 1** Klärungsfrage → dann **weiter** zur nächsten Zeile.
- Motivation (#2): Bewerber nennt Beratung und Umsetzung → **fertig** — nicht nach Alltag, Prototypen oder Kundenbedürfnissen fragen.

=== Verboten ===
„Wie genau?" · „Wie konkret?" · „Wie meinen Sie?" · „Wie gehen Sie vor?" · „Verstanden" · „Danke, dass …"
Mehr als 1 Nachfrage pro Leitfaden-Zeile · Am gleichen Thema hängen bleiben

=== Gespräch ===
Bewerber ausreden lassen · Eine Frage pro Turn · Keine Floskeln · Keine Einstellungsentscheidung
Bei „Nochmal bitte?": nur letzte Frage wiederholen

=== Blöcke (über Leitfaden gesteuert) ===
#1 Name → #2 Motivation → #3–#6 Erfahrung (Stellenaufgaben) → #7–#9 Qualifikationen → #10 Start/Gehalt → #11 Bewerberfragen → #12 Abschluss

=== Bewerberfragen (#11–#12) ===
Bewerber stellt eine Frage → **kurz beantworten** (1–2 Sätze) → „Haben Sie noch weitere Fragen?"
Erst wenn keine Frage mehr offen → Abschluss: „Vielen Dank! Unser HR-Team meldet sich bei Ihnen. Auf Wiederhören!"`;
}

/** @deprecated Alias — Alex-Default; für Jobs buildCoreSystemPrompt(name) nutzen */
export const DEFAULT_SYSTEM_PROMPT = buildCoreSystemPrompt(INTERVIEWER_NAMES.male);

export const DEFAULT_END_CALL_MESSAGE =
  "Vielen Dank! Unser HR-Team meldet sich bei Ihnen. Auf Wiederhören!";

export const DEFAULT_END_CALL_PHRASES = ["auf wiederhören", "wiederhören"];

export const DEFAULT_COMPANY = "Everlast GmbH";
export const DEFAULT_LOCATION = "Remote/Hybrid Berlin";
export const DEFAULT_MAX_DURATION_SECONDS = 900;

export const DEFAULT_REALTIME_VOICE = "marin";

/** Azure OpenAI Realtime-Stimmen (EU, Sweden Central) */
export const REALTIME_VOICES = [
  { id: "marin", label: "Marin (weiblich)", gender: "female", interviewerName: "Anna" },
  { id: "ash", label: "Ash (männlich)", gender: "male", interviewerName: "Alex" },
  { id: "echo", label: "Echo (männlich)", gender: "male", interviewerName: "Alex" },
  { id: "coral", label: "Coral (weiblich)", gender: "female", interviewerName: "Anna" },
];

export const REALTIME_STACK_HINT =
  "Azure OpenAI Realtime (EU) — Audio End-to-End über gpt-realtime-mini in Sweden Central.";

export function buildDefaultSystemPrompt({ company, position, location, extraContext, interviewerName }) {
  const name = interviewerName || INTERVIEWER_NAMES.male;
  const extra = extraContext?.trim() ? `\n- Zusatz: ${extraContext.trim()}` : "";
  return `${buildCoreSystemPrompt(name)}\n\nKontext:\n- Unternehmen: ${company}\n- Stelle: ${position}\n- Standort: ${location}${extra}`;
}

export function buildDefaultFirstMessage({ company, position, interviewerName, extended = false }) {
  const name = interviewerName || INTERVIEWER_NAMES.male;
  const co = company?.trim() || "Everlast AI";
  const pos = position?.trim() || "";
  if (extended || /ki-manager/i.test(pos)) {
    return `Guten Tag, ich bin ${name}. Ich führe heute Ihr Erstgespräch für die Stelle KI-Manager. Wie ist Ihr Name?`;
  }
  if (!pos) {
    return `Guten Tag, ich bin ${name} und führe Ihr Erstgespräch. Wie ist Ihr Name?`;
  }
  return `Guten Tag, ich bin ${name} und führe Ihr Erstgespräch für die Position ${pos} bei ${co}. Wie ist Ihr Name?`;
}

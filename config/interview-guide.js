/** Strikter Interview-Leitfaden KI-Manager — der Reihe nach, keine Vertiefung */

export const INTERVIEW_GUIDE_RULES = `
=== LEITFADEN (PFLICHT — interne To-do-Liste aus Stellenbeschreibung) ===
Arbeite **Zeile für Zeile** von #1 bis #12. Stelle immer nur die **nächste OFFENE** Zeile.
Bleib am Leitfaden — **nicht** am Inhalt der letzten Antwort hängen bleiben.

**Entscheidung nach jeder Bewerber-Antwort:**
- **Substantiell** (≥1 Satz mit Inhalt, oder Beispiel/Projekt genannt):
  → Zeile **sofort abhaken** → **nächste** Zeile. **Keine Nachfrage.**
- **Leer/unverständlich** (nur „Ähm", ein Wort, Schweigen):
  → **Genau 1** kurze Klärungsfrage zur gleichen Zeile → danach abhaken und **weiter** (max. 2 Turns pro Zeile).

**STRENG VERBOTEN (auch umformuliert):**
- „Wie genau …?" · „Wie konkret …?" · „Wie meinen Sie …?" · „Wie gehen Sie dabei vor?"
- „Verstanden —" · „Danke, dass Sie …" · „Interessant —" vor der Frage
- Nach #2 (Motivation) weiter über Beratung/Prototypen/Kundenbedürfnisse fragen — #2 ist dann **fertig**
- Mehr als **2 Turns** an derselben Leitfaden-Zeile

**FALSCH:** #2 beantwortet → „Wie meinen Sie den Alltag?" → „Wie gehen Sie konkret vor?" → „Wie schnell Prototypen?"
**RICHTIG:** #2 beantwortet → #3 Voice-KI? → #4 Projekt? → #5 Beratung? → …

**#11 Bewerberfragen (PFLICHT — vor Abschluss):**
- Zeile #11 stellen: „Haben Sie noch Fragen …?"
- Bewerber stellt **eine Frage** → **zuerst kurz antworten** (1–2 Sätze, aus Firmenkontakt/FAQ) → **nicht** sofort verabschieden
- Danach: „Haben Sie noch weitere Fragen?" — erst wenn **nein** / keine Frage mehr → #12 Abschluss
- **Verboten:** Bewerberfrage ignorieren und direkt „Auf Wiederhören" sagen
`;

export const KI_MANAGER_GUIDE_LINES = [
  { n: 1, block: "Kennenlernen", topic: "Name", ask: "Wie ist Ihr Name?" },
  { n: 2, block: "Motivation", topic: "Rolle KI-Manager", ask: "Was reizt Sie an der Rolle KI-Manager?" },
  {
    n: 3,
    block: "Erfahrung",
    topic: "Voice-/Telefon-KI live (Stellenanforderung)",
    ask: "Haben Sie schon KI-Telefonagenten oder Voice-Bots für Kunden live gebracht?",
  },
  {
    n: 4,
    block: "Erfahrung",
    topic: "KI-Projekt Idee bis Live (Stellenanforderung)",
    ask: "Beschreiben Sie kurz ein KI-Projekt, das Sie von der Idee bis live umgesetzt haben.",
  },
  {
    n: 5,
    block: "Erfahrung",
    topic: "Kundenberatung oder Schulung (Stellenanforderung)",
    ask: "Haben Sie Kunden zu KI-Strategie beraten oder praxisnahe Schulungen gegeben?",
  },
  {
    n: 6,
    block: "Erfahrung",
    topic: "Interne Automation (Stellenanforderung)",
    ask: "Haben Sie interne Workflows oder Prozesse automatisiert?",
  },
  {
    n: 7,
    block: "Arbeitsweise",
    topic: "Remote-Selbstorganisation (Qualifikation)",
    ask: "Wie organisieren Sie sich remote bei mehreren parallelen Aufgaben?",
  },
  {
    n: 8,
    block: "Arbeitsweise",
    topic: "Autodidaktik / KI-Trends (Qualifikation)",
    ask: "Wie halten Sie sich bei KI-Trends und neuen Tools auf dem Laufenden?",
  },
  {
    n: 9,
    block: "Arbeitsweise",
    topic: "Kulturfit remote-first (Qualifikation)",
    ask: "Was ist Ihnen in einem remote-first Team wichtig?",
  },
  {
    n: 10,
    block: "Start & Gehalt",
    topic: "Verfügbarkeit und Gehalt",
    ask: "Wann könnten Sie starten — und was stellen Sie sich gehaltlich vor?",
  },
  {
    n: 11,
    block: "Bewerberfragen",
    topic: "Fragen an uns",
    ask: "Haben Sie noch Fragen an uns oder zur Stelle KI-Manager? (Jede Bewerberfrage kurz beantworten, dann ggf. nach weiteren Fragen fragen.)",
  },
  {
    n: 12,
    block: "Abschluss",
    topic: "Verabschiedung",
    ask: "[Erst wenn keine offenen Bewerberfragen — Abschlusssatz sprechen, keine Frage]",
  },
];

export function formatInterviewGuide() {
  const rows = KI_MANAGER_GUIDE_LINES.map(
    (l) => `| ${String(l.n).padStart(2)} | ${l.block} | ${l.topic} | ${l.ask} |`
  ).join("\n");

  return `${INTERVIEW_GUIDE_RULES}

| # | Block | Pflicht-Thema (Stellenbeschreibung) | Frage (sinngemäß, ein Satz) |
|---|-------|--------------------------------------|-----------------------------|
${rows}`;
}

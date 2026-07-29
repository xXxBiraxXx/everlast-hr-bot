/** Rollen-Themen & Fragenpool — dynamische Nachfragen pro Block wenn Bewerber nicht von selbst antwortet */

export const BLOCK_COVERAGE = {
  block2: {
    label: "Motivation",
    minTopics: 2,
    topics: [
      "Motivation für die Rolle KI-Manager",
      "Interesse an Everlast AI — Beratung plus Umsetzung, Voice-Agenten, Done-For-You",
      "Warum die Kombination aus Beratung und technischer Umsetzung",
    ],
  },
  block3: {
    label: "Projekterfahrung",
    minTopics: 2,
    topics: [
      "Konkretes KI-/Voice-/Automatisierungsprojekt end-to-end (Rolle, Vorgehen, Ergebnis)",
      "Voice-/Telefon-KI oder Conversational AI live gebracht",
      "Kundenberatung, KI-Strategie oder praxisnahe Schulung",
      "Interne Automatisierung oder Workflow-Optimierung",
      "Technische Umsetzung — selbst gebaut, nicht nur konzipiert",
      "Anforderungen beim Kunden aufnehmen bis Live-Betrieb",
    ],
  },
  block4: {
    label: "Qualifikationen & Arbeitsweise",
    minTopics: 3,
    topics: [
      "Autodidaktik — KI-Trends und Neues selbstständig lernen",
      "Remote-Selbstorganisation und Priorisierung bei mehreren Projekten",
      "Erklärfähigkeit gegenüber nicht-technischen Kunden",
      "Detailgenauigkeit bei Anforderungen und Spezifikationen",
      "Problemlösung über Standard-Lösungen hinaus",
      "Daten/Auswertungen oder strukturierte Auswertungen",
      "Cloud- oder Deployment-Grundlagen produktiver Lösungen",
      "Teamarbeit, Eigenverantwortung, leistungsorientiert arbeiten (Kulturfit)",
      "Done-For-You — Beratung und Umsetzung statt nur Konzepte",
    ],
  },
};

export const DEFAULT_KI_MANAGER_INDUSTRY_QUESTIONS = `Haben Sie schon KI-Telefonagenten oder Voice-Bots für Kunden live gebracht — was war das Ergebnis?
Wie gehen Sie bei einem neuen Kunden von der Anforderungsanalyse bis zum produktiven Agenten vor?
Haben Sie Kunden zu KI-Strategie beraten oder praxisnahe Schulungen durchgeführt?
Wie erklären Sie komplexe KI-Themen einem nicht-technischen Ansprechpartner?
Was automatisieren Sie am liebsten — und wo setzen Sie bewusst Grenzen?
Wie halten Sie sich bei KI-Trends und neuen Tools auf dem Laufenden?
Beschreiben Sie ein Projekt, bei dem Sie selbst programmiert oder technisch gebaut haben — nicht nur konzipiert.
Haben Sie Erfahrung mit Cloud-Infrastruktur oder dem Deployment produktiver KI-Lösungen?
Wie gehen Sie mit komplexen Datenaufgaben um — Auswertungen, Reporting oder strukturierte Datenmodelle?
Wie organisieren Sie sich remote, wenn mehrere Kundenprojekte parallel laufen?
Nennen Sie ein Beispiel, wo Detailgenauigkeit bei der Umsetzung entscheidend war.
Was wäre für Sie der Unterschied zwischen reiner Beratung und Done-For-You-Umsetzung bis Live?`;

export function parseIndustryQuestions(raw) {
  return String(raw || "")
    .split("\n")
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function formatBlockTopics(block) {
  return block.topics.map((t) => `  · ${t}`).join("\n");
}

/** Fragenpool + Block-Themen für den System-Prompt (Inspiration, nicht vorlesen) */
export function formatIndustryQuestionsBlock(questions) {
  const pool = parseIndustryQuestions(questions?.length ? questions : DEFAULT_KI_MANAGER_INDUSTRY_QUESTIONS);
  const poolLines = pool.map((q) => `  - ${q}`).join("\n");

  return `

=== Block-Checkliste (Screening — flach abarbeiten) ===
Interne Checkliste — dem Bewerber **nicht** vorlesen. **Kein Verhör.**

OFFEN = Thema noch nicht angesprochen. BEANTWERTET = auch kurz/nebenbei — **nicht erneut fragen**.
„Keine Erfahrung" / „weiß nicht" = gültig → abhaken, weiter.

**Regeln:**
- Pro Pflicht-Thema: **max. 1 Frage** (+ optional 1 Klärung nur bei leerer Antwort)
- Pro Block: **max. 3–4 Fragen gesamt** — dann nächster Block
- Thema in früherem Block schon angesprochen → in späterem Block **überspringen**
- Fragen-Pool nur als Inspiration für **neue** Bereiche — **nie** zum Nachbohern am gleichen Beispiel

Block 2 — ${BLOCK_COVERAGE.block2.label} (max. 2 Fragen):
${formatBlockTopics(BLOCK_COVERAGE.block2)}

Block 3 — ${BLOCK_COVERAGE.block3.label} (max. 3 Fragen, **verschiedene** Bereiche; pro Beispiel max. 1 Nachfrage):
${formatBlockTopics(BLOCK_COVERAGE.block3)}

Block 4 — ${BLOCK_COVERAGE.block4.label} (max. 3 Fragen — nur was in Block 2–3 **noch nicht** vorkam):
${formatBlockTopics(BLOCK_COVERAGE.block4)}

Block 5 — Start & Gehalt: einmalig aktiv fragen.
Block 6 — Bewerberfragen einladen.

Fragen-Pool (nur für OFFENE **neue** Bereiche — nicht zum Vertiefen):
${poolLines}`;
}

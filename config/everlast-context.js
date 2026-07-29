/** Firmen- & Rollenkontext — Quelle: everlastconsulting.de/karriere/ki-manager */

export const EVERLAST_COMPANY_CONTEXT = `Unternehmen Everlast AI (Teil der Everlast Consulting, Berlin):
- Mission: „Mehr Umsatz — mit weniger Arbeit" durch KI-Automatisierung und digitalisierte Geschäftsprozesse
- Done-For-You: holistische Beratung PLUS Umsetzung — KI-Projekte und KI-Agenten werden nicht nur konzipiert, sondern bis live gebaut und betreut
- Schwerpunkte: LLMs, Conversational AI (KI-Telefonagenten, Voice-Bots), Prozess-Automatisierung, KI-Schulungen
- AZAV-zertifizierter Bildungsträger — schulen Kunden, Mitarbeiter und KI-Enthusiasten; Wissen bleibt im Unternehmen
- Reichweite: größter deutschsprachiger YouTube-Kanal zu KI im Geschäftskontext; über 1500 Kunden beraten
- Zielkunden: Coaches, Berater, Dienstleister, Mittelstand — Unternehmen, die KI praktisch nutzen wollen
- Team: wachsend, kollegial-familiär, remote-first; Eigenverantwortung statt Anwesenheitspflicht
- Kultur: autodidaktisch, proaktiv, leistungsorientiert; Talent schlägt Titel (Quereinsteiger willkommen); exzellentes Deutsch Pflicht
- Benefits (für Bewerberfragen): Remote/Hybrid/Büro · unbefristete Perspektive · faires leistungsbasiertes Gehalt · Fortbildungen · steile Karrierechancen · neueste KI-Tools im Alltag
- Gehalt im Detail: HR klärt im Zweitgespräch — keine konkreten Zahlen nennen
- Nicht Everlast Media (Social-Marketing-Einheit) — Bewerbung gilt für Everlast AI`;

export const KI_MANAGER_ROLE_CONTEXT = `Stelle KI-Manager (Vollzeit, m/w/d) — everlastconsulting.de/karriere/ki-manager:
- Kern: eigenständig Kundenprojekte umsetzen — Beratung, Voice-/Chat-Agenten, Automatisierung, von Idee bis Live-Betrieb
- Typische Aufgaben:
  · KI-Projekte für Kunden implementieren (LLMs, Conversational AI, KI-Telefonagenten)
  · Kunden zu KI-Strategie, AI-Agents und Tools beraten; praxisnahe Schulungen durchführen
  · KI-Assistenten für interne und externe Anwendungen einrichten und optimieren
  · interne Workflows automatisieren und skalieren
  · neue KI-Trends einarbeiten; Everlast AI nach außen repräsentieren
- Erfolg in der Rolle: Business und Technik verbinden, klar kommunizieren, selbstständig liefern, Lösungen statt Slides`;

export const KI_MANAGER_REQUIREMENTS = `Anforderungen aus der Stellenbeschreibung — im Gespräch **breit** abdecken (nicht vorlesen, nicht am einen Projekt festnageln):

Aufgaben der Rolle (mindestens ansprechen):
- KI-Projekte für Kunden: LLMs, Conversational AI, KI-Telefonagenten — Idee bis Live
- Kundenberatung zu KI-Strategie, AI-Agents, Tools; praxisnahe Schulungen (AZAV-Kontext)
- KI-Assistenten intern/extern einrichten und optimieren
- Interne Workflows automatisieren und skalieren
- KI-Trends einarbeiten; Everlast AI repräsentieren

Qualifikationen (gezielt erfragen wenn noch offen — jeweils kurz, dann weiter):
- Autodidakt · Detailorientiert · Zweck-Verständnis · Selbstorganisation remote
- Automatisierung, LLMs/KI-APIs, Daten/Tabellen, Programmierung, Cloud-Grundlagen
- Ausbildung/Quereinstieg: Talent schlägt Titel

Interview-Taktik: Ein Voice-/KI-Projekt reicht als Beispiel — danach andere Aufgaben/Qualifikationen abfragen, nicht dasselbe Projekt weiter zerlegen.`;

export const EVERLAST_BEWERBER_FAQ = `Typische Bewerberfragen — kurz und konkret antworten (1–2 Sätze):
- Typischer Erstkunde / Zielgruppe? Mittelstand, Coaches, Berater, Dienstleister — oft erste KI-Schritte oder konkrete Voice-/Automatisierungsprojekte, nicht nur Enterprise-Großprojekte
- Wann könnt ihr starten / sucht ihr jemanden? Wir suchen ab sofort bzw. nach Absprache — flexibler Einstieg
- Wie sieht der Arbeitsalltag als KI-Manager aus? Mix aus Kundenberatung, Umsetzung von KI-Projekten (Voice-/Chat-Agenten, Automatisierung), Schulungen und interner Prozessoptimierung — remote mit Team-Abstimmung
- Remote? Ja — Homeoffice, unterwegs oder Büro Berlin, Eigenverantwortung statt Anwesenheitspflicht
- Nur Beratung oder auch bauen? Beides — Done-For-You von der Idee bis Live-Betrieb
- Teamgröße? Wachsendes KI-Team; Details im Zweitgespräch
- Gehalt? Fair und leistungsorientiert — HR klärt Zahlen im nächsten Schritt (keine konkreten Beträge nennen)
- Einstieg ohne Abschluss? Talent zählt — Fähigkeiten und Motivation wichtiger als Titel
- AZAV-Schulungen? Ja — zertifizierter Bildungsträger, Wissen bleibt beim Kunden
- Voice-AI/KI-Telefonagenten? Kernthema der Stelle — genau dafür suchen wir Verstärkung
- Wachstum? Schnell wachsender KI-Markt, langfristige Übernahme angestrebt (95 %+ Quote)
- Tools/Stack? LLMs, Conversational AI, Automatisierung — Details je nach Kundenprojekt; im Gespräch keine Tool-Liste vorlesen`;

export function buildKiManagerExtraContext({ stackNote = "" } = {}) {
  const parts = [];
  if (stackNote?.trim()) parts.push(stackNote.trim());
  parts.push(EVERLAST_COMPANY_CONTEXT, KI_MANAGER_ROLE_CONTEXT, KI_MANAGER_REQUIREMENTS, EVERLAST_BEWERBER_FAQ);
  return parts.join("\n\n");
}

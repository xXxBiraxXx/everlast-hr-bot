# EU-Datenschutz — FirstCall Interview Agent

> **Stand:** 28.07.2026 · Deploy: AWS eu-central-1 + Azure Sweden Central

---

## Komponenten-Übersicht (Produktion)

| Komponente | Status | Anbieter / Region | Daten |
|---|---|---|---|
| Live-Gespräch (Audio) | **EU** | Azure OpenAI Realtime · gpt-realtime-mini · **Sweden Central** | Audio streamt Browser → ECS (Frankfurt) → Azure EU; Keys nur serverseitig |
| Post-Call-Analyse | **EU** | Azure OpenAI · gpt-5.4-mini · Sweden Central | Transkript + strukturiertes JSON |
| API / WebSocket-Proxy | **EU** | ECS Fargate · eu-central-1 | Session-Metadaten, Transkript-Backup |
| Bewerberprotokolle | **EU** | DynamoDB · eu-central-1, SSE | Protokoll, Scores, Empfehlung |
| Admin- & Interview-UI | **EU** | S3 + CloudFront · Origin Frankfurt | Statische Assets |
| CloudFront CDN | **Teilweise** | Global Edge, Origin EU | Keine Bewerber-Persistenz auf Edge |
| Slack-Benachrichtigung | **Nicht EU** | Slack / Salesforce · USA | Formatierte Zusammenfassung (kein Roh-Audio) |

**Bilanz:** Kern-Interview und Speicherung **EU** · Slack als bewusster US-Subprozessor (nur Summary).

---

## Datenfluss

```
Bewerber (Browser, DE/EU)
  → CloudFront (TLS)
  → ECS Fargate (Frankfurt)
       ├→ Azure Realtime (Sweden Central) — Live-Audio + Dialog
       ├→ DynamoDB (Frankfurt) — Jobs, Bewerberprotokolle
       └→ Nach Gespräch: Azure Chat (Sweden Central) — Analyse
  → Slack Webhook (US) — HR-Zusammenfassung
```

- **Kein Roh-Audio-Speicher** auf AWS oder Azure nach Call-Ende (nur Transkript im Browser + serverseitig für `/agent/finish`).
- **Azure-Keys** liegen in ECS-Umgebungsvariablen / SAM-Parameter, nicht im Frontend.

---

## Beachtungspunkte (Checkliste)

1. **AVV/DPA** — Microsoft Azure (EU-Region), AWS, ggf. Slack als Subprozessor
2. **Einwilligung Bewerber** — Audio-Aufzeichnung, KI-Auswertung, Weitergabe an Slack/HR
3. **Datenminimierung** — Transkript nur für Protokoll; Retention in DynamoDB definieren
4. **Zugriff** — IAM Least Privilege auf ECS Task Role, DynamoDB SSE
5. **CloudFront** — TLS, keine sensiblen Daten im Cache (API-Pfade uncached)
6. **Slack-Alternative (Zero-US)** — Microsoft Teams EU-Tenant oder nur Admin-UI ohne Messenger

---

## Konfiguration im Code

| Datei | Inhalt |
|---|---|
| `config/agent-defaults.js` | Interview-Rahmen, Stimmen, Hochdeutsch |
| `config/everlast-context.js` | Stellen- & Firmenkontext |
| `config/analysis-schema.json` | Bewerberprotokoll-Schema |
| `aws/template.yaml` | ECS, DynamoDB, CloudFront — Region eu-central-1 |
| `src/azure-realtime-ws.js` | Proxy zu Azure Realtime (Keys serverseitig) |
| `src/agent-engine.js` | Post-Call-Analyse Azure EU |

Env: `AZURE_OPENAI_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_REALTIME_DEPLOYMENT`, `SLACK_WEBHOOK_URL`.

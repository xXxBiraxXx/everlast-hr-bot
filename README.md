# FirstCall — Azure Realtime Interview Agent

Automatisierter Erstgespräch-Agent für **Everlast AI** (Stelle KI-Manager). Live-Gespräch über **Azure OpenAI Realtime** (EU, Sweden Central), Post-Call-Analyse und Slack-Protokoll.

**Repository:** https://github.com/xXxBiraxXx/everlast-hr-bot

## Live (AWS eu-central-1)

| Seite | URL |
|-------|-----|
| **Admin** | https://d3if0ntz1xhplf.cloudfront.net/admin.html |
| **Interview** | https://d3if0ntz1xhplf.cloudfront.net/interview.html?id=ki-manager |
| **Health** | https://d3if0ntz1xhplf.cloudfront.net/health |

Lokal: `npm run dev:local` → http://localhost:3001

## Architektur

```mermaid
sequenceDiagram
    participant B as Bewerber
    participant F as Browser
    participant CF as CloudFront + ECS
    participant A as Azure Realtime EU
    participant L as Azure Chat EU
    participant SL as Slack

    B->>F: Mikrofon
    F->>CF: WSS /agent/realtime-ws
    CF->>A: Audio-Proxy
    loop Gespräch
        B->>A: Audio
        A->>B: Anna/Alex
    end
    F->>CF: POST /agent/finish
    CF->>L: analyzeInterview()
    CF->>SL: Bewerberprotokoll
```

**Interview:** Anna (weiblich, Marin/Coral) oder Alex (männlich, Ash/Echo) · 6 Blöcke mit dynamischer Block-Checkliste · Hochdeutsch.

**Nach dem Call:** Transkript → `gpt-5.4-mini` (JSON) → DynamoDB + Slack `#hr-interviews`.

## Quick Start

```bash
cp .env.example .env
# AZURE_OPENAI_KEY, AZURE_OPENAI_ENDPOINT, SLACK_WEBHOOK_URL

npm install
npm run dev:local
```

## Konfiguration

| Datei | Zweck |
|-------|--------|
| `config/agent-defaults.js` | System-Prompt, Stimmen, 6 Interview-Blöcke |
| `config/everlast-context.js` | Everlast AI + KI-Manager Stellenkontext |
| `config/job-questions.js` | Block-Checkliste, dynamische Fragenpool |
| `config/analysis-schema.json` | JSON-Schema Bewerberprotokoll |

Admin: Stimmen-Varianten anlegen, **Testhören**, Take-Home-Doku unter Tab „Take-Home“.

## API

| Route | Beschreibung |
|-------|----------------|
| `GET/POST /jobs` | Stellen verwalten |
| `WS /agent/realtime-ws?jobId=` | Live-Interview |
| `POST /agent/finish` | Transkript → Analyse → Slack |
| `POST /voice-preview` | Stimmen-Vorschau (Admin) |
| `GET /health` | Status (ECS/DynamoDB) |

## Deploy

```bash
./scripts/deploy-aws.sh              # Vollständig (Docker + ECS + Frontend)
./scripts/deploy-aws.sh --frontend-only   # Nur admin.html / JS — ohne .env
```

**Erst-Deploy:** `.env` mit `SLACK_WEBHOOK_URL`, `AZURE_OPENAI_KEY`, `AZURE_OPENAI_ENDPOINT` nötig.  
**Updates:** Keys bleiben in AWS — `.env` nur zum Rotieren optional.

Voraussetzungen: AWS CLI, SAM CLI, Docker.

Stack: **ECS Fargate** + ALB + **CloudFront** + DynamoDB + S3 (Static). Region `eu-central-1`. Realtime-Audio geht direkt Browser → ECS → Azure Sweden Central.

## Projektstruktur

```
everlast/
├── config/           # Prompts, Stellenkontext, Analyse-Schema
├── src/
│   ├── dev-server.js           # Express + Static + API
│   ├── azure-realtime-ws.js    # WebSocket-Proxy
│   ├── agent-engine.js         # Post-Call-Analyse
│   └── slack-notifier.js
├── public/
│   ├── admin.html
│   ├── interview.html
│   └── js/realtime-interview.js
├── aws/template.yaml           # ECS + CloudFront
└── scripts/deploy-aws.sh
```

Datenschutz: [EU-DATENSCHUTZ.md](./EU-DATENSCHUTZ.md)

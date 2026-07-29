#!/usr/bin/env bash
# Azure OpenAI Modell deployen + Keys anzeigen (EU: Sweden Central)
set -euo pipefail

RG="${AZURE_RG:-everlast}"
NAME="${AZURE_OPENAI_NAME:-everlast-openai}"
DEPLOY="${AZURE_DEPLOYMENT:-gpt-5-mini}"
MODEL="${AZURE_MODEL:-gpt-5-mini}"
VERSION="${AZURE_MODEL_VERSION:-2025-08-07}"
SKU="${AZURE_SKU:-GlobalStandard}"

echo "→ Login prüfen…"
az account show >/dev/null 2>&1 || {
  echo "Bitte zuerst: az login"
  exit 1
}

echo "→ Deployment $DEPLOY …"
az cognitiveservices account deployment create \
  --name "$NAME" \
  --resource-group "$RG" \
  --deployment-name "$DEPLOY" \
  --model-name "$MODEL" \
  --model-version "$VERSION" \
  --model-format OpenAI \
  --sku-name "$SKU" \
  --sku-capacity 1 \
  --output none 2>/dev/null || echo "(Deployment existiert evtl. schon — weiter)"

ENDPOINT=$(az cognitiveservices account show -n "$NAME" -g "$RG" --query properties.endpoint -o tsv)
KEY=$(az cognitiveservices account keys list -n "$NAME" -g "$RG" --query key1 -o tsv)

echo ""
echo "✅ Fertig — für .env / Azure OpenAI:"
echo "   Region:   swedencentral"
echo "   Endpoint: $ENDPOINT"
echo "   Key:      $KEY"
echo ""
echo "In .env eintragen: AZURE_OPENAI_KEY, AZURE_OPENAI_ENDPOINT"

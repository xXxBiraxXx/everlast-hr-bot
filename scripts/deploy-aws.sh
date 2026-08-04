#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

REGION="${AWS_REGION:-eu-central-1}"
STACK="everlast-interview-agent"
REPO="everlast-firstcall"
ECS_CLUSTER="everlast-firstcall"
ECS_SERVICE="everlast-firstcall"
FRONTEND_ONLY=false

usage() {
  cat <<EOF
Usage: ./scripts/deploy-aws.sh [--frontend-only]

  (default)     Docker + SAM/ECS + Frontend (S3/CloudFront)
  --frontend-only   Nur Frontend (admin.html, JS) — ohne Keys/.env

Secrets (.env): nur nötig beim Erst-Deploy oder zum Rotieren von Keys.
Bestehender Stack: vorhandene AWS-Parameter werden automatisch beibehalten.
EOF
}

for arg in "$@"; do
  case "$arg" in
    --frontend-only) FRONTEND_ONLY=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "❌ Unbekanntes Argument: $arg"; usage; exit 1 ;;
  esac
done

if ! aws sts get-caller-identity &>/dev/null; then
  echo "❌ AWS CLI nicht konfiguriert."
  exit 1
fi

if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

stack_exists() {
  aws cloudformation describe-stacks \
    --stack-name "$STACK" \
    --region "$REGION" \
    --query 'Stacks[0].StackStatus' \
    --output text 2>/dev/null \
    | grep -qvE '^(DELETE_COMPLETE|None|$)'
}

# CloudFormation-Override: Wert aus .env, sonst bei Update vorherigen Wert behalten.
cf_param() {
  local key="$1"
  local var_name="$2"
  local value="${!var_name:-}"

  if [ -n "$value" ]; then
    printf 'ParameterKey=%s,ParameterValue=%s' "$key" "$value"
  elif stack_exists; then
    printf 'ParameterKey=%s,UsePreviousValue=true' "$key"
  else
    echo "❌ ${var_name} fehlt — für Erst-Deploy .env anlegen (oder Variable exportieren)." >&2
    exit 1
  fi
}

# Wie cf_param, aber mit Fallback-Default beim Erst-Deploy (Parameter hat Template-Default).
cf_param_default() {
  local key="$1"
  local var_name="$2"
  local default="$3"
  local value="${!var_name:-}"

  if [ -n "$value" ]; then
    printf 'ParameterKey=%s,ParameterValue=%s' "$key" "$value"
  elif stack_exists; then
    printf 'ParameterKey=%s,UsePreviousValue=true' "$key"
  else
    printf 'ParameterKey=%s,ParameterValue=%s' "$key" "$default"
  fi
}

sync_frontend() {
  FRONTEND_URL="$(aws cloudformation describe-stacks \
    --stack-name "$STACK" \
    --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" \
    --output text)"

  BUCKET="$(aws cloudformation describe-stacks \
    --stack-name "$STACK" \
    --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='StaticBucketName'].OutputValue" \
    --output text)"

  cat > "$ROOT/public/js/config.js" <<EOF
window.APP_CONFIG = {
  apiUrl: "${FRONTEND_URL}",
  frontendUrl: "${FRONTEND_URL}",
  localMode: false
};
EOF

  echo "🌐 Frontend → S3…"
  aws s3 sync "$ROOT/public/" "s3://${BUCKET}/" \
    --exclude ".DS_Store" \
    --region "$REGION"

  DIST_ID="$(aws cloudfront list-distributions \
    --query "DistributionList.Items[?DomainName=='${FRONTEND_URL#https://}'].Id | [0]" \
    --output text)"
  if [ -n "$DIST_ID" ] && [ "$DIST_ID" != "None" ]; then
    aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null
  fi

  echo ""
  echo "✅ Frontend deploy fertig"
  echo "   Admin:     ${FRONTEND_URL}/admin.html"
  echo "   Interview: ${FRONTEND_URL}/interview.html?id=ki-manager"
}

if [ "$FRONTEND_ONLY" = true ]; then
  if ! stack_exists; then
    echo "❌ Stack ${STACK} existiert nicht — Erst-Deploy ohne --frontend-only ausführen."
    exit 1
  fi
  echo "📦 Defaults…"
  npm run generate-defaults
  sync_frontend
  exit 0
fi

if ! command -v sam &>/dev/null; then
  echo "❌ AWS SAM CLI fehlt. Install: brew install aws-sam-cli"
  exit 1
fi

if ! command -v docker &>/dev/null; then
  echo "❌ Docker fehlt."
  exit 1
fi

if stack_exists; then
  echo "ℹ️  Stack existiert — Secrets aus .env optional (sonst AWS-Parameter unverändert)."
else
  echo "ℹ️  Erst-Deploy — .env mit SLACK_WEBHOOK_URL, AZURE_OPENAI_KEY, AZURE_OPENAI_ENDPOINT nötig."
fi

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
ECR_URI="${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com/${REPO}"

echo "📦 Dependencies & defaults…"
npm ci --omit=dev
npm run generate-defaults

echo "🐳 ECR login & image build…"
aws ecr describe-repositories --repository-names "$REPO" --region "$REGION" >/dev/null 2>&1 \
  || aws ecr create-repository --repository-name "$REPO" --region "$REGION" >/dev/null

aws ecr get-login-password --region "$REGION" \
  | docker login --username AWS --password-stdin "${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com"

docker build --platform linux/amd64 -t "${REPO}:latest" "$ROOT"
docker tag "${REPO}:latest" "${ECR_URI}:latest"
docker push "${ECR_URI}:latest"

VPC_ID="$(aws ec2 describe-vpcs --region "$REGION" --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)"
SUBNETS="$(aws ec2 describe-subnets --region "$REGION" --filters Name=default-for-az,Values=true --query 'Subnets[*].SubnetId' --output text | tr '\t' ',')"

SAM_PARAMS=(
  "$(cf_param SlackWebhookUrl SLACK_WEBHOOK_URL)"
  "$(cf_param AzureOpenAiKey AZURE_OPENAI_KEY)"
  "$(cf_param_default AzureOpenAiEndpoint AZURE_OPENAI_ENDPOINT 'https://everlast-openai.openai.azure.com')"
  "$(cf_param_default AzureOpenAiDeployment AZURE_OPENAI_DEPLOYMENT 'gpt-5.4-mini')"
  "$(cf_param_default AzureOpenAiRealtimeDeployment AZURE_OPENAI_REALTIME_DEPLOYMENT 'gpt-realtime-mini')"
  "ParameterKey=ImageUri,ParameterValue=${ECR_URI}:latest"
)

if stack_exists; then
  SAM_PARAMS+=(
    "ParameterKey=VpcId,UsePreviousValue=true"
    "ParameterKey=SubnetIds,UsePreviousValue=true"
  )
else
  SAM_PARAMS+=(
    "ParameterKey=VpcId,ParameterValue=${VPC_ID}"
    "ParameterKey=SubnetIds,ParameterValue=${SUBNETS}"
  )
fi

echo "🚀 SAM deploy (${REGION})…"
cd "$ROOT/aws"
sam deploy \
  --stack-name "$STACK" \
  --region "$REGION" \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides "${SAM_PARAMS[@]}" \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset

echo "♻️  ECS — neues Image laden (force-new-deployment)…"
aws ecs update-service \
  --cluster "$ECS_CLUSTER" \
  --service "$ECS_SERVICE" \
  --force-new-deployment \
  --region "$REGION" \
  --output json >/dev/null

echo "⏳ Warte auf stabilen ECS-Service…"
aws ecs wait services-stable \
  --cluster "$ECS_CLUSTER" \
  --services "$ECS_SERVICE" \
  --region "$REGION"
echo "✅ ECS stabil — Backend auf neuem Image"

sync_frontend

API_URL="$(aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" \
  --output text)"

echo "   API:       ${API_URL}"
echo "   Realtime:  ${API_URL/https/wss}/agent/realtime-ws"

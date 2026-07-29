#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

REGION="${AWS_REGION:-eu-central-1}"
STACK="everlast-interview-agent"
REPO="everlast-firstcall"
ECS_CLUSTER="everlast-firstcall"
ECS_SERVICE="everlast-firstcall"

if ! command -v sam &>/dev/null; then
  echo "❌ AWS SAM CLI fehlt. Install: brew install aws-sam-cli"
  exit 1
fi

if ! command -v docker &>/dev/null; then
  echo "❌ Docker fehlt."
  exit 1
fi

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

: "${SLACK_WEBHOOK_URL:?SLACK_WEBHOOK_URL fehlt in .env}"
: "${AZURE_OPENAI_KEY:?AZURE_OPENAI_KEY fehlt in .env}"
: "${AZURE_OPENAI_ENDPOINT:?AZURE_OPENAI_ENDPOINT fehlt in .env}"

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

echo "🚀 SAM deploy (${REGION}, VPC ${VPC_ID})…"
cd "$ROOT/aws"
sam deploy \
  --stack-name "$STACK" \
  --region "$REGION" \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    "SlackWebhookUrl=${SLACK_WEBHOOK_URL}" \
    "AzureOpenAiKey=${AZURE_OPENAI_KEY}" \
    "AzureOpenAiEndpoint=${AZURE_OPENAI_ENDPOINT}" \
    "AzureOpenAiDeployment=${AZURE_OPENAI_DEPLOYMENT:-gpt-5.4-mini}" \
    "AzureOpenAiRealtimeDeployment=${AZURE_OPENAI_REALTIME_DEPLOYMENT:-gpt-realtime-mini}" \
    "ImageUri=${ECR_URI}:latest" \
    "VpcId=${VPC_ID}" \
    "SubnetIds=${SUBNETS}" \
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

FRONTEND_URL="$(aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" \
  --output text)"

# API und Frontend laufen über dieselbe CloudFront-Domain
API_URL="$FRONTEND_URL"

BUCKET="$(aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='StaticBucketName'].OutputValue" \
  --output text)"

cat > "$ROOT/public/js/config.js" <<EOF
window.APP_CONFIG = {
  apiUrl: "${API_URL}",
  frontendUrl: "${FRONTEND_URL}",
  localMode: false
};
EOF

echo "🌐 Frontend → S3…"
aws s3 sync "$ROOT/public/" "s3://${BUCKET}/" \
  --exclude ".DS_Store" \
  --region "$REGION"

DIST_ID="$(aws cloudfront list-distributions --query "DistributionList.Items[?DomainName=='${FRONTEND_URL#https://}'].Id | [0]" --output text)"
if [ -n "$DIST_ID" ] && [ "$DIST_ID" != "None" ]; then
  aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null
fi

echo ""
echo "✅ Deploy fertig"
echo "   Admin:     ${FRONTEND_URL}/admin.html"
echo "   Interview: ${FRONTEND_URL}/interview.html?id=ki-manager"
echo "   API:       ${API_URL}"
echo "   Realtime:  ${API_URL/https/wss}/agent/realtime-ws"

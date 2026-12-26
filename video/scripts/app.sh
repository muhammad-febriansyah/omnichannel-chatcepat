#!/usr/bin/env bash
# Runs the app against the throwaway demo database, never the real one.
#   bash video/scripts/app.sh web|engine
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
export DATABASE_URL_SYNC=postgresql://demo:demo@127.0.0.1:5434/chatcepat_video
export DATABASE_URL=postgresql+asyncpg://demo:demo@127.0.0.1:5434/chatcepat_video
export REDIS_URL=redis://127.0.0.1:6390/0
export SERVICE_TOKEN=video-demo-token
export ENGINE_INTERNAL_URL=http://127.0.0.1:8100/internal/v1
if [ "$1" = web ]; then
  export CHANNEL_CRED_KEY=$(printf 'demo-demo-demo-demo-demo-demo-12' | base64) # 32 bytes, demo only
  export TELEGRAM_WEBHOOK_BASE=https://demo.test
  export NODE_OPTIONS="--import $PWD/video/scripts/fake-telegram.mjs"
  cd web && exec npx next start -p 3100
fi
# Only the AI settings come from .env, so nothing here can send email or messages.
while IFS= read -r line; do export "${line%%=*}=$(sed -E "s/^['\"]|['\"]$//g" <<<"${line#*=}")"; done \
  < <(grep -E '^(LLM_|OPENAI_|EMBEDDING_|CHANNEL_CRED_KEY=)' .env)
cd engine && exec .venv/bin/python -m uvicorn app.main:app --port 8100

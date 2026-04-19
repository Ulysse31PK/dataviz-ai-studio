#!/bin/bash
# Post-deployment smoke tests for DataViz AI Studio
# Usage: ./scripts/smoke-test.sh [BASE_URL]
# Example: ./scripts/smoke-test.sh https://api.dataviz.studio
#
# Exit codes: 0 = all tests passed, 1 = at least one test failed

set -euo pipefail

BASE_URL="${1:-http://localhost:4000}"
FRONTEND_URL="${2:-http://localhost:3000}"
PASS=0
FAIL=0
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

check() {
  local name="$1"
  local expected_status="$2"
  local actual_status="$3"
  local body="$4"

  if [ "$actual_status" -eq "$expected_status" ]; then
    echo -e "${GREEN}✓${NC} $name (HTTP $actual_status)"
    PASS=$((PASS + 1))
  else
    echo -e "${RED}✗${NC} $name — expected HTTP $expected_status, got $actual_status"
    echo "  Body: $(echo "$body" | head -c 200)"
    FAIL=$((FAIL + 1))
  fi
}

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  DataViz AI Studio — Smoke Tests"
echo "  API: $BASE_URL"
echo "  Frontend: $FRONTEND_URL"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# ── Health ────────────────────────────────────────────────────────────────────

echo "### Health Checks"

response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" "$BASE_URL/api/v1/health")
body=$(cat /tmp/smoke_body.txt)
check "GET /api/v1/health" 200 "$response" "$body"

# Check DB + Redis components in health response
if echo "$body" | grep -q '"database"'; then
  echo -e "  ${GREEN}↳${NC} Database component present"
else
  echo -e "  ${YELLOW}⚠${NC} Database component not found in health response"
fi

# ── Auth ──────────────────────────────────────────────────────────────────────

echo ""
echo "### Auth Endpoints"

# Register should return 400 (invalid body) not 5xx
response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"invalid"}')
body=$(cat /tmp/smoke_body.txt)
check "POST /api/v1/auth/register (invalid body → 400)" 400 "$response" "$body"

# Login with wrong credentials should return 401
response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"nonexistent@test.com","password":"wrongpassword"}')
body=$(cat /tmp/smoke_body.txt)
check "POST /api/v1/auth/login (wrong creds → 401)" 401 "$response" "$body"

# ── Protected routes (no token) ───────────────────────────────────────────────

echo ""
echo "### Protected Routes (no token → 401)"

for endpoint in "/api/v1/products" "/api/v1/customers" "/api/v1/transactions" "/api/v1/tenants/me" "/api/v1/chat/conversations"; do
  response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" "$BASE_URL$endpoint")
  body=$(cat /tmp/smoke_body.txt)
  check "GET $endpoint (no token → 401)" 401 "$response" "$body"
done

# ── Public endpoints ──────────────────────────────────────────────────────────

echo ""
echo "### Public Endpoints"

# Webhook should return 400 (no body/signature) not 401 or 5xx
response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/webhooks/cinetpay" \
  -H "Content-Type: application/json" \
  -d '{}')
body=$(cat /tmp/smoke_body.txt)
check "POST /api/v1/webhooks/cinetpay (no sig → 400)" 400 "$response" "$body"

# ── Frontend ──────────────────────────────────────────────────────────────────

echo ""
echo "### Frontend"

response=$(curl -s -o /tmp/smoke_body.txt -w "%{http_code}" "$FRONTEND_URL")
body=$(cat /tmp/smoke_body.txt)
check "GET / (frontend root → 200 or 307)" 200 "$response" "$body" || \
  check "GET / (frontend root → redirect 307)" 307 "$response" "$body"

# ── Summary ───────────────────────────────────────────────────────────────────

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$((PASS + FAIL))
echo "  Results: $PASS/$TOTAL passed"
if [ $FAIL -gt 0 ]; then
  echo -e "  ${RED}$FAIL test(s) FAILED${NC}"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  exit 1
else
  echo -e "  ${GREEN}All smoke tests PASSED ✓${NC}"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  exit 0
fi

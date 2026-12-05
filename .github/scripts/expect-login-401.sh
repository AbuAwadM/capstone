#!/usr/bin/env bash
# Usage: expect-login-401.sh <base URL>
# Logs in with an account that doesn't exist and expects 401 Unauthorized.
# The answer comes from the users table, so it proves the API is up, reaches
# its database and is migrated. Retries while a sleeping Render service wakes up.
set -euo pipefail
url="$1/api/auth/login"
for attempt in $(seq 1 10); do
  status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 -X POST "$url" \
    -H "Content-Type: application/json" \
    -d '{"email": "smoke-test@invalid", "password": "not-a-real-account"}' || true)
  if [ "$status" = "401" ]; then
    echo "Login check OK (401 for an unknown account)."
    exit 0
  fi
  echo "Attempt $attempt: got HTTP $status, retrying..."
  sleep 6
done
echo "::error::Expected 401 from $url, last got HTTP $status"
exit 1

#!/bin/sh
set -eu

# Runtime env injection for the web bundle.
# The app reads window.__ENV.EXPO_PUBLIC_BACKEND_URL (see src/api/backendClient.js).
BACKEND_URL="${EXPO_PUBLIC_BACKEND_URL:-}"
# Set EXPO_PUBLIC_DISABLE_ANTIDEBUG=1 to keep DevTools/inspect usable (see src/utils/security.js).
DISABLE_ANTIDEBUG="${EXPO_PUBLIC_DISABLE_ANTIDEBUG:-}"

cat > /usr/share/nginx/html/env.js <<EOF
// Generated at container startup.
window.__ENV = window.__ENV || {};
window.__ENV.EXPO_PUBLIC_BACKEND_URL = "${BACKEND_URL}";
window.__ENV.EXPO_PUBLIC_DISABLE_ANTIDEBUG = "${DISABLE_ANTIDEBUG}";
EOF

exec nginx -g 'daemon off;'






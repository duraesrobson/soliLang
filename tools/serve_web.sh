#!/usr/bin/env bash
# Monta e serve o soliLang Studio localmente: ./tools/serve_web.sh [porta]
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
porta="${1:-8000}"

bash "$raiz/tools/build_web.sh"
cd "$raiz/dist"
echo "soliLang Studio em http://localhost:$porta"
python3 -m http.server "$porta"

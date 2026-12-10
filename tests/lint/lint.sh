#!/usr/bin/env bash
# Extrait le gros <script> de index.html et le passe à ESLint (règles dans eslint.config.mjs).
# Usage : bash tests/lint/lint.sh   (nécessite Node ; installe eslint dans un dossier temporaire)
set -e
ici="$(cd "$(dirname "$0")" && pwd)"; racine="$ici/../.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
PY=python3; python3 -c "" 2>/dev/null || PY=python
"$PY" - "$racine/index.html" "$tmp/app.js" <<'PY'
import re, sys
html = open(sys.argv[1], encoding='utf-8').read()
open(sys.argv[2], 'w', encoding='utf-8').write(max(re.findall(r'<script>(.*?)</script>', html, re.S), key=len))
PY
"$PY" - "$racine/admin.html" "$tmp/admin.js" <<'PY'
import re, sys
html = open(sys.argv[1], encoding='utf-8').read()
open(sys.argv[2], 'w', encoding='utf-8').write(max(re.findall(r'<script>(.*?)</script>', html, re.S), key=len))
PY
cp "$ici/eslint.config.mjs" "$tmp/"
cd "$tmp" && npm init -y >/dev/null && npm i --silent eslint@9 globals@15 && npx eslint app.js admin.js && echo "✓ Aucune erreur de code"

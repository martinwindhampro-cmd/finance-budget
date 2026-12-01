#!/usr/bin/env bash
# Teste firestore.rules sur le véritable émulateur Firestore (projet fictif « demo-securite », aucun accès réel).
#   1) les attaques doivent être refusées et les usages normaux acceptés (attaques.js) ;
#   2) toutes les opérations des scénarios de l'appli doivent rester acceptées (rejouer.js).
# Prérequis : Java 21+, firebase-tools, et les paquets @firebase/rules-unit-testing + firebase
#             (dans tests/rules/node_modules, ou désignés par NODE_PATH).
set -u
cd "$(dirname "$0")/../.."
LOGS="$(mktemp -d)"
[ -d tests/node_modules ] || (cd tests && npm install --silent)
# t36 piège volontairement les données (les règles les refuseraient) : il ne sert pas au rejeu
for t in tests/t*.js; do n=$(basename "$t" .js); [ "$n" = t36 ] && continue; (cd tests && OPLOG="$(cygpath -m "$LOGS" 2>/dev/null || echo "$LOGS")/$n.json" timeout 300 node "$n.js" ../index.html >/dev/null 2>&1); done
echo "journaux : $(ls "$LOGS" | wc -l) scénarios"
export LOGS_DIR="$(cygpath -m "$LOGS" 2>/dev/null || echo "$LOGS")"
firebase emulators:exec --only firestore --project demo-securite "node tests/rules/attaques.js && node tests/rules/rejouer.js \"$LOGS_DIR\""
code=$?
rm -rf "$LOGS"
exit $code

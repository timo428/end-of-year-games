#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js fehlt. Bitte einmal installieren: https://nodejs.org (LTS-Version), dann diese Datei erneut öffnen."
  open "https://nodejs.org"
  read -p "Enter zum Schließen"
  exit 1
fi
(sleep 1; open "http://localhost:8080") &
node server.js

#!/bin/sh
# Double-click to start Watch Kit on a Mac (needs Node.js 18+, nodejs.org). Close this window to stop it.
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Watch Kit needs Node.js 18 or newer: https://nodejs.org"; read -r _; exit 1; }
( sleep 1; open "http://localhost:4400" ) &
exec node server.mjs "$@"

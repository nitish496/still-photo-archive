#!/bin/bash
URL="http://127.0.0.1:5173/"

stop_with_message() {
  echo "$1"
  echo "Press Return to close."
  read -r
  exit 1
}

cd "$(dirname "$0")" || stop_with_message "The project folder could not be opened."

# If this app is already running, just open it.
if curl --silent --fail --max-time 2 "$URL" 2>/dev/null | grep -q "<title>STILL — Photo Archive</title>"; then
  open "$URL"
  exit 0
fi
if lsof -nP -iTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
  stop_with_message "Another program, or an unresponsive preview, is using port 5173. In its Terminal window, press Control+C, then double-click this file again."
fi
if ! command -v npm >/dev/null 2>&1; then
  stop_with_message "Node.js is not installed. Install the LTS version from https://nodejs.org, then double-click this file again."
fi
# Install on first use, and again whenever the dependency list has changed.
if [ ! -x node_modules/.bin/vite ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Installing project dependencies..."
  npm install || stop_with_message "Dependency installation failed. Check your internet connection and try again."
  touch node_modules/.package-lock.json
fi
npm run dev -- --open

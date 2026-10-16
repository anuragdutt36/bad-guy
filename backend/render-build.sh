#!/usr/bin/env bash
# Exit on error
set -o errexit

# Skip downloading Chrome binary — we use Render's system Chromium instead
export PUPPETEER_SKIP_DOWNLOAD=true
export PUPPETEER_SKIP_CHROME_HEADLESS_SHELL_DOWNLOAD=true

npm install

# Install system Chromium on Render (Debian/Ubuntu based)
if command -v apt-get &> /dev/null; then
  echo "[RENDER BUILD] Installing system Chromium..."
  apt-get update -qq && apt-get install -y -qq chromium || true
fi

npm run build

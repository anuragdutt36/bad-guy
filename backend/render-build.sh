#!/usr/bin/env bash
# Exit on error
set -o errexit

export PUPPETEER_SKIP_CHROME_HEADLESS_SHELL_DOWNLOAD=true

npm install
npm run build

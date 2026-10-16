#!/usr/bin/env bash
# Exit on error
set -o errexit

npm install
cd backend && npm install && npm run build

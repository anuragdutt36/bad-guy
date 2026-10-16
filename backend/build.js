const path = require('path');
const puppeteer = require('puppeteer');
const fs = require('fs');
const { execSync } = require('child_process');

console.log('[BUILD] Checking Puppeteer Chrome installation...');

let alreadyInstalled = false;
try {
  const executablePath = puppeteer.executablePath();
  if (executablePath && fs.existsSync(executablePath)) {
    console.log('[BUILD] Chrome is already installed at:', executablePath);
    alreadyInstalled = true;
  }
} catch (e) {
  // Not installed yet
}

if (!alreadyInstalled) {
  const cacheDir = path.join(__dirname, '.puppeteer-cache');
  if (fs.existsSync(cacheDir)) {
    console.log('[BUILD] Cleaning corrupted or incomplete .puppeteer-cache directory...');
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }

  console.log('[BUILD] Installing Chrome browser for Puppeteer...');
  try {
    execSync('npx puppeteer browsers install chrome', {
      stdio: 'inherit',
      cwd: __dirname,
      env: {
        ...process.env,
        PUPPETEER_SKIP_CHROME_HEADLESS_SHELL_DOWNLOAD: 'true'
      }
    });
  } catch (err) {
    console.error('[BUILD ERROR] Failed to install Chrome:', err.message);
    process.exit(1);
  }
}

try {
  const finalPath = puppeteer.executablePath();
  if (!finalPath || !fs.existsSync(finalPath)) {
    console.error('[BUILD ERROR] Chrome executable not found at:', finalPath);
    process.exit(1);
  }
  console.log('[BUILD SUCCESS] Verified Chrome executable at:', finalPath);
} catch (err) {
  console.error('[BUILD ERROR] Failed to resolve Chrome path:', err.message);
  process.exit(1);
}


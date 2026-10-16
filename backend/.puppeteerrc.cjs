const { join } = require("path");

/**
 * @type {import("puppeteer").Configuration}
 */
module.exports = {
  // Store Puppeteer browser inside the project directory so Render persists it across build and runtime
  cacheDirectory: join(__dirname, ".puppeteer-cache"),
};

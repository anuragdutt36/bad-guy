const path = require("path");

module.exports = {
  cacheDirectory: path.join(__dirname, ".puppeteer-cache"),
  skipDownload: true,
  chrome: {
    skipDownload: true
  },
  "chrome-headless-shell": {
    skipDownload: true
  }
};

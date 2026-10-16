
const path = require("path");

module.exports = {
  cacheDirectory: path.join(__dirname, ".puppeteer-cache"),
  chrome: {
    skipDownload: false
  },
  "chrome-headless-shell": {
    skipDownload: true
  }
};

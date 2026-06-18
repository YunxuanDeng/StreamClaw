---
name: web-scraping
description: When the user asks you to pull data from a web page, scrape a URL, extract information from a website, or monitor a page for changes.
---

# Tools available
For static pages and APIs (fast, lightweight), feel free to use `curl` to fetch the raw HTML or JSON, then parse it:

```
curl -s "https://example.com/page" | head -100
```

For JavaScript-heavy pages (dashboards, SPAs), feel free to use Puppeteer via a Node.js script:

```
node -e "
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.goto('URL_HERE', { waitUntil: 'networkidle2', timeout: 30000 });
  const content = await page.evaluate(() => document.body.innerText);
  console.log(content);
  await browser.close();
})();
"
```

## General Workflow
1. Try `curl` first since it is faster and lighter
2. If the page returns empty/minimal HTML (SPA), switch to Puppeteer
3. Extract the specific data points the user needs; don't dump raw HTML
4. Present results in a clean table or structured format
5. Save raw data to `media/outbound/` if the user wants to keep it

## Some more rules
1. Use `--no-sandbox` flag with Puppeteer (required in Docker)
2. Set a timeout on all page loads (30s default)
3. If a page requires authentication, stop and ask the user
4. Respect `robots.txt` when scraping third-party sites. Do not abuse API calls
5. For repeated scraping tasks, suggest saving the script for reuse
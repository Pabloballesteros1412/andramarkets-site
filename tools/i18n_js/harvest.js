// The keys the site's scripts make once a page has loaded, for tools/i18n_extract.py.
// Reads the copies of the pages in one language built with an empty catalogue (I18N_EMPTY=1),
// so they are in English and assets/i18n.js is on every one; with window.__I18N_HARVEST set the
// engine records every key it looks up. Each page is scrolled to its foot and its filters, tabs
// and switches are pressed once, so more of what the scripts write is seen.
// Usage: node harvest.js <base url> <lang> <pages.json> <out.json>
// Uses the Playwright of the machine it runs on (require("playwright")).
const { chromium } = require("playwright");
const fs = require("fs");

const [base, lang, pagesFile, outFile] = process.argv.slice(2);
const pages = JSON.parse(fs.readFileSync(pagesFile, "utf8"));
const PRESS = '.chip, [role="tab"], button[aria-pressed], .seg button, [data-range], [data-tab], .tabs button';

async function one(ctx, path) {
  const page = await ctx.newPage();
  const keys = new Set();
  try {
    await page.goto(`${base}/${lang}/${path}`, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    });
    await page.waitForTimeout(800);
    const n = await page.locator(PRESS).count();
    for (let i = 0; i < Math.min(n, 24); i++) {
      try { await page.locator(PRESS).nth(i).click({ timeout: 800, noWaitAfter: true }); await page.waitForTimeout(150); } catch (e) { /* hidden or gone */ }
      if (!page.url().includes(`/${lang}/${path}`.replace(/index\.html$/, ""))) break; // a press that left the page
    }
    await page.waitForTimeout(600);
    (await page.evaluate(() => Array.from(window.__I18N_HARVEST || []))).forEach(k => keys.add(k));
  } catch (e) {
    console.error("harvest:", path, e.message.split("\n")[0]);
  }
  await page.close();
  return [...keys];
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => {
    window.__I18N_HARVEST = new Set();
    try { localStorage.setItem("andra-consent", JSON.stringify({ at: Date.now() })); } catch (e) { /* none */ }
  });
  // never reach outside the site: no widgets, no APIs
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort());
  const out = {};
  const queue = pages.slice();
  async function worker() {
    while (queue.length) { const p = queue.shift(); out[p] = await one(ctx, p); }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  await browser.close();
  fs.writeFileSync(outFile, JSON.stringify(out));
})();

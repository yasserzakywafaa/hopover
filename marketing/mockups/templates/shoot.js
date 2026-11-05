const { chromium } = require('playwright');
const out = process.argv[2];
const shots = [
  ['home-desktop', '/en', 1440, 900],
  ['home-tablet', '/en', 1024, 768],
  ['home-phone', '/en', 390, 844],
  ['pricing-desktop', '/en/pricing', 1440, 900],
  ['pricing-phone', '/en/pricing', 390, 844],
  ['niche-desktop', '/en/squarespace-to-shopify/jewelry', 1440, 900],
  ['niche-phone', '/en/squarespace-to-shopify/jewelry', 390, 844],
];
(async () => {
  const b = await chromium.launch();
  for (const [name, path, w, h] of shots) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, colorScheme: 'light' });
    await ctx.addInitScript(() => { try { localStorage.setItem('cookieConsent', 'declined'); } catch {} });
    const p = await ctx.newPage();
    await p.goto('https://www.hopover.net' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${name}.png` });
    if (name === 'home-desktop' || name === 'home-phone') await p.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
    await ctx.close();
    await new Promise(r => setTimeout(r, 1000));
  }
  await b.close();
})();

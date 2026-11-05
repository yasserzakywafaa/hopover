const { chromium } = require('playwright');
const [dir, dsf, ...names] = process.argv.slice(2);
(async () => { const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: +dsf })).newPage();
  for (const n of names) { await p.goto(`file://${dir}/${n}.html`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: `${dir}/out/${n}.png` }); }
  await b.close(); })();

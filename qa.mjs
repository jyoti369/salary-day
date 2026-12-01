// Browser QA with bots. Serve dist/ on :8769 (or URL=...). Run: PW=<playwright path> node qa.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PW || 'playwright');
const URL = process.env.URL || 'http://localhost:8769/'; mkdirSync('qa-shots', { recursive: true });
const errors = []; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await chromium.launch();

async function open(opts, tag) {
  const ctx = await b.newContext(opts); const p = await ctx.newPage();
  p.on('console', m => m.type() === 'error' && errors.push(tag + ': ' + m.text()));
  p.on('pageerror', e => errors.push(tag + ': ' + e.message));
  p.on('request', r => { if (r.url().includes('abacus')) errors.push(tag + ': bot hit the counter'); });
  await p.goto(URL + '?vs=12.5'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  return { ctx, p };
}
const fits = p => p.evaluate(() => {
  const r = e => document.querySelector(e).getBoundingClientRect(), vis = [...document.querySelectorAll('.overlay')].find(o => !o.hidden);
  const card = vis ? vis.querySelector('.card').getBoundingClientRect() : null, ov = vis ? vis.getBoundingClientRect() : null;
  return { scroll: document.documentElement.scrollHeight - innerHeight, right: Math.max(r('.app').right, card ? card.right : 0), vw: innerWidth, cardFits: !card || (card.top >= ov.top - 1 && card.bottom <= ov.bottom + 1) };
});
// aim: tap the free hand closest to the pile, like a focused human
async function playAim(p, everyMs) {
  for (let i = 0; i < 400; i++) {
    if (await p.isVisible('#end')) break;
    const pt = await p.evaluate(() => {
      if (!st || st.phase !== 'play') return null;
      const hs = st.hands.filter(h => h.state !== 'slapped' && h.x > 0 && h.x < W && h.y > 0 && h.y < H);
      if (!hs.length) return null;
      hs.sort((a, b) => Math.hypot(a.x - PX, a.y - PY) - Math.hypot(b.x - PX, b.y - PY));
      const r = cv.getBoundingClientRect(), h = hs[0];
      return [r.left + (h.x * scale + ox) / dpr, r.top + (h.y * scale + oy) / dpr];
    });
    if (pt) await p.mouse.click(pt[0], pt[1]);
    await p.waitForTimeout(everyMs);
  }
  await p.waitForSelector('#end:not([hidden])', { timeout: 30000 });
  return p.evaluate(() => st.r);
}
async function playIdle(p) { await p.waitForSelector('#end:not([hidden])', { timeout: 40000 }); return p.evaluate(() => st.r); }

for (const [opts, tag] of [[{ ...devices['Pixel 7'] }, 'mobile'], [{ ...devices['iPhone SE'] }, 'iphone-se'], [{ viewport: { width: 1280, height: 680 } }, 'laptop-short'], [{ viewport: { width: 1280, height: 900 } }, 'desktop']]) {
  const { ctx, p } = await open(opts, tag);
  ok((await p.textContent('#challenge')).includes('12.5'), `${tag}: challenge banner`);
  let f = await fits(p); ok(f.scroll <= 1 && f.right <= f.vw && f.cardFits, `${tag}: setup fits one screen ${JSON.stringify(f)}`);
  await p.screenshot({ path: `qa-shots/${tag}-1-setup.png` });
  if (tag === 'mobile') {
    await p.click('.chip[data-s="200000"]'); await p.click('#startBtn'); await p.waitForTimeout(700);
    await p.screenshot({ path: `qa-shots/${tag}-2-tds.png` });
    await p.waitForTimeout(2500); await p.screenshot({ path: `qa-shots/${tag}-3-play.png` });
    const idle = await playIdle(p);
    console.log(`  idle (no taps) @2L: kept ${idle.pct}%  tds ${idle.tds}  grabbed ${idle.grabbed}  top ${idle.top}`);
    ok(idle.tds === 24375 && idle.salary === idle.tds + idle.grabbed + idle.kept, `${tag}: money adds up (salary = TDS + grabbed + kept)`);
    ok(idle.pct < 25, `${tag}: doing nothing keeps little (${idle.pct}%)`);
    await p.click('#again'); await p.click('#startBtn');
    const aim = await playAim(p, 450);   // slow-ish human
    console.log(`  aiming bot @2L: kept ${aim.pct}%  slaps ${await p.evaluate(() => st.slaps)}`);
    ok(aim.pct > idle.pct + 15, `${tag}: slapping keeps clearly more (${aim.pct}% vs ${idle.pct}%)`);
    ok(aim.salary === aim.tds + aim.grabbed + aim.kept, `${tag}: money adds up after slaps`);
    await p.screenshot({ path: `qa-shots/${tag}-4-end.png` });
    const png = await p.evaluate(async () => (await card()).toDataURL()); writeFileSync('qa-shots/5-card.png', Buffer.from(png.split(',')[1], 'base64'));
    ok(png.length > 20000, 'share card renders');
    console.log('--- share ---\n' + await p.evaluate(() => shareText(st.r)));
    await p.reload(); await p.waitForTimeout(300);
    ok((await p.textContent('#best')).includes(String(aim.pct)), `${tag}: best survives refresh`);
    ok(await p.evaluate(() => document.querySelector('.chip[aria-pressed="true"]').dataset.s) === '200000', `${tag}: salary pick survives refresh`);
  } else {
    await p.click('#startBtn'); const r = await playAim(p, 450);
    console.log(`  ${tag} aiming bot @${r.salary}: kept ${r.pct}%`);
  }
  f = await fits(p); ok(f.scroll <= 1 && f.right <= f.vw && f.cardFits, `${tag}: result fits one screen ${JSON.stringify(f)}`);
  if (tag !== 'mobile') await p.screenshot({ path: `qa-shots/${tag}-4-end.png` });
  await ctx.close();
}
{ // zero-TDS salary path
  const { ctx, p } = await open({ ...devices['Pixel 7'] }, 'zero-tds');
  await p.click('.chip[data-s="100000"]'); await p.click('#startBtn'); const r = await playIdle(p);
  ok(r.tds === 0 && (await p.textContent('#endFact')).includes('₹0 TDS'), 'zero-TDS salary shows the rebate line');
  await ctx.close();
}
{ const ctx = await b.newContext({ viewport: { width: 1200, height: 630 } }); const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(600); await p.screenshot({ path: 'og.png' }); await ctx.close(); }
await b.close();
ok(errors.length === 0, 'no console errors / no counter hits' + (errors.length ? ': ' + errors.join(' | ') : ''));

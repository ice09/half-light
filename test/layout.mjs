// Layout regression check: the ASCII grid, top/status bars and sidebar must fit
// every common viewport (and survive the longest mission + active side job).
import { launch, url } from './_pw.mjs';
import assert from 'node:assert/strict';

const browser = await launch();
const failures = [];
const sizes = [[1920,1080],[1536,864],[1440,900],[1440,840],[1366,768],[1280,720],[1200,700],[1100,650],[1024,600],[844,390],[700,500],[390,844],[375,667],[360,740],[320,568]];

for (const [w, h] of sizes) {
  const mobile = w <= 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(220);
  const titleBad = await page.evaluate(() => {
    const t = document.querySelector('.title-inner').getBoundingClientRect();
    return document.documentElement.scrollWidth > innerWidth + 1 || t.left < 0 || t.right > innerWidth + 1;
  });
  if (titleBad) failures.push(`${w}x${h}: title overflows horizontally`);
  await page.evaluate(() => document.getElementById('btn-start').click());
  await page.waitForTimeout(260);

  const check = async (state) => page.evaluate((state) => {
    const v = [];
    const IH = innerHeight, IW = innerWidth;
    const rect = e => e.getBoundingClientRect();
    const vis = e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && rect(e).width > 0; };
    if (document.documentElement.scrollWidth > IW + 1) v.push('page scrolls horizontally');
    const sb = document.querySelector('.statusbar');
    if (sb.scrollWidth > sb.clientWidth + 1) v.push('statusbar overflows');
    for (const el of document.querySelectorAll('.topbar .brand, .top-actions > *, .topbar .ticker')) {
      if (!vis(el)) continue;
      const b = rect(el);
      if (b.left < 0 || b.right > IW + 1) v.push('topbar overflow: ' + el.className + ' ' + el.id);
    }
    const vp = rect(document.getElementById('viewport')), gr = rect(document.getElementById('grid'));
    const view = window.__HL.view;
    if (gr.width > vp.width + 1 || gr.height > vp.height + 1) v.push(`grid ${gr.width.toFixed(1)}x${gr.height.toFixed(1)} > viewport ${vp.width.toFixed(1)}x${vp.height.toFixed(1)}`);
    if (gr.left < vp.left - 1 || gr.right > vp.right + 1 || gr.top < vp.top - 1 || gr.bottom > vp.bottom + 1) v.push('grid outside viewport');
    const rows = document.querySelectorAll('#grid .grid-row');
    if (rows.length !== view.rows) v.push(`row count ${rows.length} != ${view.rows}`);
    const hs = [...rows].map(r => rect(r).height);
    if (Math.max(...hs) - Math.min(...hs) > 0.1) v.push('row heights differ');
    if (Math.abs(gr.height - view.rows * view.linePx) > 1) v.push(`grid height ${gr.height.toFixed(1)} != rows*line ${ (view.rows * view.linePx).toFixed(1) }`);
    const side = document.querySelector('.sidebar');
    if (vis(side)) {
      if (side.scrollHeight > side.clientHeight + 1) v.push(`sidebar clips ${side.scrollHeight - side.clientHeight}px`);
      const lay = rect(document.querySelector('.layout')).bottom;
      for (const p of side.querySelectorAll('.panel')) if (vis(p) && rect(p).bottom > lay + 1) v.push('sidebar panel below layout');
    }
    return { v, state, view: [view.cols, view.rows, view.fs], sideHidden: !vis(side) };
  }, state);

  let r = await check('fresh');
  for (const x of r.v) failures.push(`${w}x${h} [${x.state}]: ${x}`);
  // hardest sidebar state: 3 keys in, side job active (long mission copy + side job block)
  await page.evaluate(() => {
    const H = window.__HL, S = H.S;
    S.relays.capsule = S.relays.bazaar = S.relays.spire = true;
    S.flags.metMama = true; S.flags.side = 1;
    H.debugTeleport(15, 90, 'down');
    document.getElementById('vp-district').classList.remove('show');
  });
  await page.waitForTimeout(120);
  r = await check('mid-game+side');
  for (const x of r.v) failures.push(`${w}x${h} [${x.state}]: ${x}`);
  if (errs.length) failures.push(`${w}x${h}: page errors ${errs.join('; ')}`);
  await ctx.close();
}
await browser.close();
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('LAYOUT_OK', sizes.length + ' viewports');

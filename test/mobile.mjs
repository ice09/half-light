import { launch, url, shot } from './_pw.mjs';
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs=[]; page.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(600);
await page.screenshot({ path: shot('m-title.png') });
console.log('title metrics:', await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, titleIn: document.querySelector('.title-inner').getBoundingClientRect().toJSON(), view: window.__HL.view })));
await page.locator('#btn-start').tap();
await page.waitForTimeout(450);
await page.screenshot({ path: shot('m-play.png') });
console.log('play metrics:', await page.evaluate(() => { const p=window.__HL.S.player; const vp=document.getElementById('viewport').getBoundingClientRect(); const grid=document.getElementById('grid').getBoundingClientRect(); const touch=document.getElementById('touch').getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: innerWidth, p, view: window.__HL.view, vp: vp.toJSON(), grid: grid.toJSON(), touch: touch.toJSON() }; }));
// move up via synthetic pointerdown for 350ms
const before = await page.evaluate(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y }));
await page.locator('[data-move="up"]').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true });
await page.waitForTimeout(320);
await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })));
await page.waitForTimeout(120);
const after = await page.evaluate(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y }));
console.log('touch move', before, after);
// tap warp button
await page.locator('#t-warp').tap();
await page.waitForTimeout(250);
await page.screenshot({ path: shot('m-warp.png') });
console.log('overlay after warp tap:', await page.evaluate(() => window.__HL.overlay?.type));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);
// open manual via title? open map button in topbar
await page.locator('#btn-map').tap(); await page.waitForTimeout(300);
await page.screenshot({ path: shot('m-map.png') });
console.log('overlay after map tap:', await page.evaluate(() => window.__HL.overlay?.type));
console.log('errors', errs);
await browser.close();

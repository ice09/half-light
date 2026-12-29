import { launch, url, shot } from './_pw.mjs';
import assert from 'node:assert/strict';
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('console', m => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
const H = (expr, arg) => page.evaluate(expr, arg);
await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(500);

// manual from title
await page.keyboard.press('h'); await page.waitForTimeout(150);
assert.equal(await H(() => window.__HL.overlay?.type), 'manual');
assert.equal(await H(() => window.__HL.mode), 'title');
await page.keyboard.press('Escape'); await page.waitForTimeout(120);
assert.equal(await H(() => window.__HL.overlay), null);
assert.equal(await H(() => window.__HL.mode), 'title');

await page.keyboard.press('Enter'); await page.waitForTimeout(300);
assert.equal(await H(() => window.__HL.mode), 'play');

// sound toggle
const snd0 = await H(() => document.getElementById('btn-sound').textContent);
await page.click('#btn-sound'); await page.waitForTimeout(100);
const snd1 = await H(() => ({ txt: document.getElementById('btn-sound').textContent, muted: localStorage.getItem('hl.muted'), log: document.getElementById('log').textContent }));
await page.click('#btn-sound'); await page.waitForTimeout(80);
assert.notEqual(snd1.txt, snd0); assert.equal(snd1.muted, '1');
assert.ok(snd1.log.includes('Audio muted'));
assert.equal(await H(() => localStorage.getItem('hl.muted')), '0');

// real keyboard pulse locking (Space)
await H(() => window.__HL.debugOpenRelay('capsule')); await page.waitForTimeout(100);
await page.evaluate(() => { const p = window.__HL.pulse; p.pos = Math.min(.96, p.zoneStart + p.zoneW + .25); });
await page.keyboard.press('Space'); await page.waitForTimeout(80);
let ps = await H(() => ({ locks: window.__HL.pulse?.locks, msg: document.getElementById('pulse-msg')?.textContent }));
assert.equal(ps.locks, 0); assert.ok(ps.msg.includes('DESYNC'));
for (let k = 0; k < 2; k++) {
  await page.evaluate(() => { const p = window.__HL.pulse; p.pos = p.zoneStart + p.zoneW / 2; });
  await page.keyboard.press('Space'); await page.waitForTimeout(90);
}
let st = await H(() => ({ cap: window.__HL.S.relays.capsule, overlay: window.__HL.overlay }));
assert.equal(st.cap, true); assert.equal(st.overlay, null);

// slash command: scan via terminal
await page.keyboard.press('/'); await page.waitForTimeout(60);
assert.equal(await H(() => document.activeElement === document.getElementById('cmd')), true);
await page.keyboard.type('scan'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
st = await H(() => ({ scans: window.__HL.S.stats.scans, focus: document.activeElement === document.getElementById('cmd'), log: document.getElementById('log').textContent }));
assert.equal(st.scans, 1); assert.equal(st.focus, true);
await page.keyboard.press('Escape'); await page.waitForTimeout(60);
assert.equal(await H(() => document.activeElement === document.getElementById('cmd')), false);

// prompt click opens vending
await H(() => window.__HL.debugTeleport(113, 87, 'up')); await page.waitForTimeout(100);
assert.equal(await H(() => document.getElementById('vp-prompt').hidden), false);
await page.click('#vp-prompt'); await page.waitForTimeout(180);
assert.equal(await H(() => window.__HL.overlay?.type), 'vending');
await page.keyboard.press('Escape'); await page.waitForTimeout(100);

// hazard drain + blackout at home
const hz = await H(() => { const H = window.__HL; for (let y = 0; y < H.H; y++) for (let x = 0; x < H.W; x++) if (H.HAZ[y * H.W + x]) return [x, y]; return null; });
assert.ok(hz);
await H(() => { window.__HL.S.integrity = 9; window.__HL.S.lastNode = 'home'; });
await H(([x, y]) => window.__HL.debugTeleport(x, y), hz);
const t0 = Date.now();
await page.waitForTimeout(900);
st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, credits: window.__HL.S.credits, integrity: window.__HL.S.integrity, log: document.getElementById('log').textContent }));
assert.deepEqual([st.x, st.y], [15, 90], 'blackout respawns at last jack');
assert.equal(st.credits, 20, 'blackout costs 15c (10 start + 25 relay - 15 blackout)');
assert.ok(st.integrity >= 59 && st.integrity <= 62, 'integrity reboots to 60%, got ' + st.integrity);
assert.ok(st.log.includes('Uplink lost'));

// collect all ten echoes for real via debug helper (each modal closed), check third ending unlock
for (const id of ['e1','e2','e3','e4','e5','e6','e7','e8','e9','e10']) {
  const ok = await H(id => window.__HL.debugCollectEcho(id), id);
  assert.ok(ok);
  await page.waitForTimeout(60);
  assert.equal(await H(() => window.__HL.overlay?.type), 'echo', id + ' modal');
  await page.keyboard.press('Escape'); await page.waitForTimeout(50);
}
st = await H(() => ({ n: window.__HL.echoCount(), credits: window.__HL.S.credits, log: document.getElementById('log').textContent }));
assert.equal(st.n, 10); assert.equal(st.credits, 140);
assert.ok(st.log.includes('All ten tapes recovered'));
// relay rest via debug, then tower ready, choose third ending via key 3
await page.evaluate(() => { const H = window.__HL; H.S.flags.metMama = true; for (const r of H.RELAYS) H.debugActivateRelay(r.id); });
await page.waitForTimeout(150);
// stand adjacent to tower
await page.evaluate(() => window.__HL.debugTeleport(50, 39, 'up')); await page.waitForTimeout(80);
await page.keyboard.press('e'); await page.waitForTimeout(180);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
const enabled = await H(() => [...document.querySelectorAll('.choice-btn')].map(b => ({ t: b.textContent.trim().slice(0,32), d: b.disabled })));
assert.equal(enabled[2].d, false, 'third ending should be enabled with 10 tapes: ' + JSON.stringify(enabled));
await page.keyboard.press('3'); await page.waitForTimeout(250);
assert.equal(await H(() => window.__HL.overlay?.type), 'ending');
assert.ok((await H(() => document.querySelector('.ending-title').textContent)).includes('HALF//LIGHT'));
const stats = await H(() => [...document.querySelectorAll('.ending-stats b')].map(b => b.textContent));
assert.ok(stats.includes('10/10'));
await page.screenshot({ path: shot('x-ending-true-real.png') });
await page.keyboard.press('1'); await page.waitForTimeout(120); // keep wandering
assert.equal(await H(() => window.__HL.S.flags.ended), 'true');
assert.equal(await H(() => document.getElementById('mission-title').textContent), 'THE CITY IS YOURS');
assert.ok((await H(() => document.getElementById('ticker').textContent)).includes('ALL TEN TAPES PLAYING'));

// ending deal via debug trigger, check title and copy
await H(() => window.__HL.debugTriggerEnding('deal')); await page.waitForTimeout(200);
assert.ok((await H(() => document.querySelector('.ending-title').textContent)).includes('QUIET CITY'));
await page.screenshot({ path: shot('x-ending-deal.png') });
await page.keyboard.press('1'); await page.waitForTimeout(120);
assert.equal(await H(() => window.__HL.S.flags.ended), 'deal');
assert.ok((await H(() => document.getElementById('ticker').textContent)).includes('MERIDIAN THANKS YOU'));

assert.deepEqual(errors, []);
console.log('EXTRA_OK');
await browser.close();

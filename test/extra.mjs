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

// real keyboard pulse locking (Space): miss, normal lock, then two PERFECT locks
await H(() => { window.__HL.S.integrity = 50; });
await H(() => window.__HL.debugOpenRelay('capsule')); await page.waitForTimeout(100);
let ps = await H(() => ({ perfectW: window.__HL.pulse.perfectW, zoneW: window.__HL.pulse.zoneW }));
assert.ok(ps.perfectW > 0 && ps.perfectW < ps.zoneW, 'perfect band sits inside the lock band');
await page.evaluate(() => { const p = window.__HL.pulse; p.pos = Math.min(.96, p.zoneStart + p.zoneW + .25); });
await page.keyboard.press('Space'); await page.waitForTimeout(80);
ps = await H(() => ({ locks: window.__HL.pulse?.locks, msg: document.getElementById('pulse-msg')?.textContent }));
assert.equal(ps.locks, 0); assert.ok(ps.msg.includes('DESYNC'));
// normal lock counts, but pays no bonus
await page.evaluate(() => { const p = window.__HL.pulse; p.pos = p.zoneStart + p.zoneW * .15; });
await page.keyboard.press('Space'); await page.waitForTimeout(90);
ps = await H(() => ({ locks: window.__HL.pulse?.locks, msg: document.getElementById('pulse-msg')?.textContent, credits: window.__HL.S.credits, integrity: window.__HL.S.integrity }));
assert.equal(ps.locks, 1); assert.ok(ps.msg.includes('FIRST LOCK') && !ps.msg.includes('PERFECT'));
assert.equal(ps.credits, 10); assert.equal(ps.integrity, 50);
// a miss resets the counter, nothing else
await page.evaluate(() => { const p = window.__HL.pulse; p.pos = Math.min(.96, p.zoneStart + p.zoneW + .25); });
await page.keyboard.press('Space'); await page.waitForTimeout(90);
assert.equal(await H(() => window.__HL.pulse?.locks), 0);
assert.equal(await H(() => window.__HL.S.credits), 10);
for (let k = 0; k < 2; k++) {
  await page.evaluate(() => { const p = window.__HL.pulse; p.pos = p.zoneStart + p.zoneW / 2; });
  await page.keyboard.press('Space'); await page.waitForTimeout(90);
  if (k === 0) {
    ps = await H(() => ({ locks: window.__HL.pulse?.locks, msg: document.getElementById('pulse-msg')?.textContent, credits: window.__HL.S.credits, integrity: window.__HL.S.integrity }));
    assert.equal(ps.locks, 1); assert.ok(ps.msg.includes('PERFECT'));
    assert.equal(ps.credits, 15); assert.ok(ps.integrity >= 52 && ps.integrity < 52.5, 'perfect lock heals +2: ' + ps.integrity);
  }
}
let st = await H(() => ({ cap: window.__HL.S.relays.capsule, overlay: window.__HL.overlay, credits: window.__HL.S.credits, integrity: window.__HL.S.integrity, log: document.getElementById('log').textContent }));
assert.equal(st.cap, true); assert.equal(st.overlay, null);
assert.equal(st.credits, 45, 'perfect locks: 10 start + 2×5 bonus + 25 relay');
assert.ok(st.integrity >= 64 && st.integrity < 64.5, 'perfect locks: 50 + 2×2 + 10 relay, got ' + st.integrity);
assert.equal((st.log.match(/Perfect carrier lock/g) || []).length, 2, 'both perfect locks logged');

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
assert.equal(st.credits, 30, 'blackout costs 15c (10 start + 10 perfect bonus + 25 relay - 15 blackout)');
assert.ok(st.integrity >= 59 && st.integrity <= 62, 'integrity reboots to 60%, got ' + st.integrity);
assert.ok(st.log.includes('Uplink lost'));

// storm cache: high-value echo behind a hazard belt, safe lanes and a cracked-wall blink shortcut
const cache = await H(() => {
  const H = window.__HL, { W, H: HH, SOL, HAZ, CH, CL, ECHOES } = H;
  const e9 = ECHOES.find(e => e.id === 'e9');
  let hazBand = true;
  for (let y = 9; y <= 11; y++) for (let x = 56; x <= 60; x++) if (!HAZ[y * W + x]) hazBand = false;
  const seen = new Uint8Array(W * HH), q = [[15, 90]]; seen[90 * W + 15] = 1;
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= HH) continue;
      const ni = ny * W + nx;
      if (seen[ni] || SOL[ni] || HAZ[ni] || H.isLockedEntity(nx, ny)) continue;
      seen[ni] = 1; q.push([nx, ny]);
    }
  }
  return {
    value: e9.value, hazBand, safeReach: !!seen[e9.y * W + e9.x],
    crack: { ch: CH[6 * W + 57], solid: !!SOL[6 * W + 57] },
    label: Array.from({ length: 6 }, (_, i) => CH[8 * W + 51 + i]).join(''),
    directRisk: !!HAZ[9 * W + 59] && !!HAZ[10 * W + 59] && !!HAZ[11 * W + 59],
  };
});
assert.equal(cache.value, 36, 'e9 is the triple-payout storm cache');
assert.ok(cache.hazBand && cache.directRisk, 'hazard belt guards the cache door');
assert.equal(cache.safeReach, true, 'a hazard-free route reaches the cache');
assert.equal(cache.crack.ch, '▚'); assert.equal(cache.crack.solid, true); assert.equal(cache.label, 'CRACK↗');
// blink through the cracked wall lands inside, beside the echo
await H(() => window.__HL.debugTeleport(56, 6, 'right')); await page.waitForTimeout(100);
await page.keyboard.press('q'); await page.waitForTimeout(280);
st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, echoes: Object.keys(window.__HL.S.echoes), overlay: window.__HL.overlay }));
assert.deepEqual([st.x, st.y], [60, 6], 'blink through cracked wall lands inside the cache');
assert.ok(!st.echoes.includes('e9'), 'the shortcut lands beside the echo, not on it');
const creditsBeforeCache = await H(() => window.__HL.S.credits);
await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(150); await page.keyboard.up('ArrowLeft');
await page.waitForTimeout(120);
assert.equal(await H(() => window.__HL.overlay?.type), 'echo');
assert.deepEqual(await H(() => [window.__HL.S.player.x, window.__HL.S.player.y]), [59, 6]);
assert.ok((await H(() => document.querySelector('#overlay-card .dlg-role')?.textContent || '')).includes('storm cache'));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);
st = await H(() => ({ n: window.__HL.echoCount(), credits: window.__HL.S.credits, log: document.getElementById('log').textContent }));
assert.equal(st.n, 1); assert.equal(st.credits, creditsBeforeCache + 36, 'storm cache pays triple (36c)');
assert.ok(st.log.includes('“TEST PATTERN”') || st.log.includes('"TEST PATTERN"'));

// collect the other nine echoes via debug helper (each modal closed), check third ending unlock
for (const id of ['e1','e2','e3','e4','e5','e6','e7','e8','e10']) {
  const ok = await H(id => window.__HL.debugCollectEcho(id), id);
  assert.ok(ok);
  await page.waitForTimeout(60);
  assert.equal(await H(() => window.__HL.overlay?.type), 'echo', id + ' modal');
  await page.keyboard.press('Escape'); await page.waitForTimeout(50);
}
st = await H(() => ({ n: window.__HL.echoCount(), credits: window.__HL.S.credits, log: document.getElementById('log').textContent }));
assert.equal(st.n, 10); assert.equal(st.credits, 174, '9×12c + 36c storm cache + 30c carried');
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

import { launch, url, shot } from './_pw.mjs';
import assert from 'node:assert/strict';

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('console', m => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(500);

const H = (expr, arg) => page.evaluate(expr, arg);
async function standAdjacent(x, y) {
  const r = await page.evaluate(([x, y]) => {
    const HL = window.__HL;
    const cands = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']];
    for (const [dx, dy, dir] of cands) {
      const sx = x + dx, sy = y + dy;
      if (HL.isWalkable(sx, sy)) { HL.debugTeleport(sx, sy, dir); return { ok: true, sx, sy, dir, face: HL.S.player.dir, px: HL.S.player.dir }; }
    }
    return { ok: false };
  }, [x, y]);
  assert.ok(r.ok, `no walkable tile adjacent to ${x},${y}`);
  await page.waitForTimeout(60);
  return r;
}
async function closeAnyOverlay() {
  if (await H(() => !!window.__HL.overlay)) { await page.keyboard.press('Escape'); await page.waitForTimeout(80); }
}

// 1. title, start
assert.equal(await H(() => window.__HL.mode), 'title');
assert.ok(await H(() => !document.getElementById('btn-resume').hidden === false));
await page.keyboard.press('Enter');
await page.waitForTimeout(250);
assert.equal(await H(() => window.__HL.mode), 'play');
assert.equal(await H(() => window.__HL.S.player.x), 15);
assert.equal(await H(() => window.__HL.S.player.y), 90);

// 2. real movement + sprint
const p0 = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, steps: window.__HL.S.stats.steps }));
await page.keyboard.down('d'); await page.waitForTimeout(380); await page.keyboard.up('d');
const p1 = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, steps: window.__HL.S.stats.steps }));
assert.ok(p1.x > p0.x, 'holding D should run east');
assert.ok(p1.steps >= p0.steps + 2, 'should take multiple steps');
await page.keyboard.down('Shift'); await page.keyboard.down('s'); await page.waitForTimeout(300);
const p2 = await H(() => ({ y: window.__HL.S.player.y, stamina: window.__HL.S.stamina, steps: window.__HL.S.stats.steps }));
await page.keyboard.up('s'); await page.keyboard.up('Shift');
assert.ok(p2.y > p1.y, 'sprint south moves');
assert.ok(p2.stamina < 0.99, 'sprint drains stamina');
await page.waitForTimeout(350);
assert.ok(await H(() => window.__HL.S.stamina > 0.9), 'stamina regenerates');

// 3. vault: blink through wall, collect echo 10, blink out
await H(() => window.__HL.debugTeleport(55, 97, 'down'));
await page.keyboard.press('q');
await page.waitForTimeout(220);
let st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, overlay: window.__HL.overlay?.type, echoes: Object.keys(window.__HL.S.echoes), blinkCD: window.__HL.S.stats.blinks, credits: window.__HL.S.credits }));
assert.deepEqual([st.x, st.y], [55, 102], 'blink should land inside vault');
assert.equal(st.overlay, undefined);
await page.keyboard.down('ArrowUp'); await page.waitForTimeout(120); await page.keyboard.up('ArrowUp');
await page.waitForTimeout(120);
st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, overlay: window.__HL.overlay?.type, echoes: Object.keys(window.__HL.S.echoes), credits: window.__HL.S.credits }));
assert.deepEqual([st.x, st.y], [55, 101], 'step onto echo');
assert.equal(st.overlay, 'echo');
assert.ok(st.echoes.includes('e10'));
assert.equal(st.credits, 22, 'echo pays +12');
await page.screenshot({ path: shot('g-echo.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
assert.equal(await H(() => window.__HL.overlay), null);
// wait out cooldown and blink back out (facing up from 55,101 -> out to the north)
await page.waitForTimeout(1700);
await page.keyboard.press('q');
await page.waitForTimeout(200);
st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, overlay: window.__HL.overlay?.type }));
assert.ok(st.y <= 97 && !(st.x >= 52 && st.x <= 58 && st.y >= 98 && st.y <= 104), 'second blink exits the vault, got ' + JSON.stringify(st));
if (st.overlay) await page.keyboard.press('Escape');

// 4. locked tower check
await standAdjacent(50, 38);
await page.keyboard.press('e');
await page.waitForTimeout(200);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
assert.ok((await H(() => document.querySelector('.dlg-text').textContent)).includes('FIVE KEYS'));
await page.keyboard.press('Escape');

// 5. vending: stim + shell
await H(() => { window.__HL.S.credits = 120; window.__HL.S.integrity = 40; });
await standAdjacent(36, 82);
await page.keyboard.press('e');
await page.waitForTimeout(200);
assert.equal(await H(() => window.__HL.overlay?.type), 'vending');
await page.keyboard.press('1'); // stim
await page.waitForTimeout(150);
st = await H(() => ({ c: window.__HL.S.credits, i: window.__HL.S.integrity, max: window.__HL.S.maxIntegrity }));
assert.equal(st.c, 105); assert.ok(st.i >= 90 && st.i < 91, 'stim restores 50, got ' + st.i);
await page.keyboard.press('2'); // shell
await page.waitForTimeout(150);
st = await H(() => ({ c: window.__HL.S.credits, i: window.__HL.S.integrity, max: window.__HL.S.maxIntegrity, shell: Object.keys(window.__HL.S.shell) }));
assert.equal(st.c, 65); assert.equal(st.max, 125); assert.ok(st.i >= 115 && st.i < 120, 'shell adds 25 + cap raise, got ' + st.i); assert.ok(st.shell.includes('v_capsule'));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);

// 6. relay 1 via real interact + solve
await standAdjacent(47, 72);
await page.keyboard.press('e');
await page.waitForTimeout(180);
assert.equal(await H(() => window.__HL.overlay?.type), 'pulse');
await page.screenshot({ path: shot('g-pulse.png') });
assert.ok(await H(() => window.__HL.debugSolvePulse()));
await page.waitForTimeout(80);
assert.equal(await H(() => window.__HL.pulse?.locks), 1);
assert.ok(await H(() => window.__HL.debugSolvePulse()));
await page.waitForTimeout(150);
st = await H(() => ({ relays: window.__HL.S.relays, overlay: window.__HL.overlay, nodes: window.__HL.S.nodes, credits: window.__HL.S.credits, mission: document.getElementById('mission-title').textContent }));
assert.equal(st.relays.capsule, true); assert.equal(st.overlay, null); assert.equal(st.nodes.bazaar, true);
assert.equal(st.mission, 'MAMA KNOWS');
// inspect active relay prompt
assert.ok((await H(() => document.getElementById('vp-prompt-text').textContent)).startsWith('INSPECT RELAY'));

// 7. warp T -> bazaar
await page.keyboard.press('t');
await page.waitForTimeout(160);
assert.equal(await H(() => window.__HL.overlay?.type), 'warp');
assert.equal(await H(() => document.querySelectorAll('.warp-btn').length), 2);
// player is not on home, so the first non-here jack (home) is focused; arrow down to Mama Volt's
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(50);
assert.ok((await H(() => document.activeElement?.textContent || '')).includes('MAMA'));
await page.keyboard.press('Enter');
await page.waitForTimeout(220);
st = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, warps: window.__HL.S.stats.warps, overlay: window.__HL.overlay, sector: document.getElementById('stat-sector').textContent }));
assert.deepEqual([st.x, st.y], [95, 91]); assert.equal(st.warps, 1); assert.equal(st.overlay, null); assert.ok(st.sector.includes('NIGHT BAZAAR'));

// 8. Mama + side job
await standAdjacent(89, 92);
await page.keyboard.press('e'); await page.waitForTimeout(150);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
await page.keyboard.press('1'); await page.waitForTimeout(120); // TAKE PACKET
assert.equal(await H(() => window.__HL.S.flags.side), 1);
assert.ok(await H(() => window.__HL.S.flags.metMama));
assert.ok(await H(() => !document.getElementById('side-job').hidden));
await page.keyboard.press('1'); await page.waitForTimeout(120); // take packet close
assert.equal(await H(() => window.__HL.overlay), null);
assert.equal(await H(() => document.getElementById('mission-title').textContent), 'RECOVER THE KEYS');

// 9. deliver packet to K-0 at docks (need to reach him; use debug teleport adjacent)
const k0 = await standAdjacent(204, 83);
await page.keyboard.press('e'); await page.waitForTimeout(150);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
await page.keyboard.press('1'); await page.waitForTimeout(160);
st = await H(() => ({ side: window.__HL.S.flags.side, credits: window.__HL.S.credits }));
assert.equal(st.side, 2);
assert.ok(st.credits > 65, 'side job pays');
await page.screenshot({ path: shot('g-k0.png') });
await page.keyboard.press('1'); await page.waitForTimeout(100);
assert.equal(await H(() => window.__HL.overlay), null);

// 10. other relays via real pulse
for (const [id, rx, ry] of [['bazaar', 119, 88], ['spire', 111, 26], ['gardens', 169, 25], ['docks', 161, 74]]) {
  await standAdjacent(rx, ry);
  await page.keyboard.press('e'); await page.waitForTimeout(150);
  assert.equal(await H(() => window.__HL.overlay?.type), 'pulse', id + ' should open pulse');
  assert.ok(await H(() => window.__HL.debugSolvePulse()));
  assert.ok(await H(() => window.__HL.debugSolvePulse()));
  await page.waitForTimeout(120);
  assert.equal(await H(id => window.__HL.S.relays[id], id), true, id + ' should be online');
}
st = await H(() => ({ active: window.__HL.activeRelayCount(), nodes: window.__HL.S.nodes, mission: document.getElementById('mission-title').textContent, overlay: window.__HL.overlay }));
assert.equal(st.active, 5); assert.equal(st.nodes.static, true); assert.equal(st.overlay, null); assert.equal(st.mission, 'END THE BROADCAST');
await page.screenshot({ path: shot('g-relays.png') });

// 11. tower: locked? now open -> choose ending open -> keep wandering
await standAdjacent(50, 38);
await page.keyboard.press('e'); await page.waitForTimeout(180);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
const labels = await H(() => [...document.querySelectorAll('.choice-btn')].map(b => b.textContent.trim()));
assert.equal(labels.length, 4);
assert.ok(labels[2].includes('01/10') && (await H(() => document.querySelectorAll('.choice-btn')[2].disabled)));
await page.screenshot({ path: shot('g-whiteout.png') });
await page.keyboard.press('1'); await page.waitForTimeout(250);
assert.equal(await H(() => window.__HL.overlay?.type), 'ending');
assert.ok((await H(() => document.querySelector('.ending-title').textContent)).includes('LOUD CITY'));
await page.screenshot({ path: shot('g-ending.png') });
await page.keyboard.press('1'); await page.waitForTimeout(150);
st = await H(() => ({ ended: window.__HL.S.flags.ended, overlay: window.__HL.overlay, mission: document.getElementById('mission-title').textContent }));
assert.equal(st.ended, 'open'); assert.equal(st.overlay, null); assert.equal(st.mission, 'THE CITY IS YOURS');

// 12. commands
await page.keyboard.press('/');
await page.keyboard.type('status'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
assert.ok((await H(() => document.getElementById('log').textContent)).includes('thread: THE CITY IS YOURS'));
await page.keyboard.type('warp arcade'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
assert.ok((await H(() => document.getElementById('log').textContent)).includes('not mapped yet'));
await page.keyboard.type('echoes'); await page.keyboard.press('Enter');
await page.keyboard.press('Escape');
assert.equal(await H(() => document.activeElement === document.getElementById('cmd')), false);

// 13. scan discovers nearby nodes and pings echoes (stand in underline near nodes)
await H(() => window.__HL.debugTeleport(80, 48, 'right'));
await page.waitForTimeout(1700);
await page.keyboard.press('r'); await page.waitForTimeout(150);
st = await H(() => ({ nodes: window.__HL.S.nodes, scans: window.__HL.S.stats.scans, log: document.getElementById('log').textContent }));
assert.equal(st.nodes.underline, true);
assert.ok(st.scans >= 1);

// 14. persistence: reload and resume
const before = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, credits: window.__HL.S.credits, relays: window.__HL.S.relays, ended: window.__HL.S.flags.ended, side: window.__HL.S.flags.side }));
await page.waitForTimeout(300);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
assert.equal(await H(() => window.__HL.mode), 'title');
assert.equal(await H(() => document.getElementById('btn-resume').hidden), false);
const resumeLabel = await H(() => document.getElementById('btn-resume').textContent);
assert.ok(resumeLabel.includes('RESUME'));
await page.keyboard.press('r'); await page.waitForTimeout(300);
const after = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y, credits: window.__HL.S.credits, relays: window.__HL.S.relays, ended: window.__HL.S.flags.ended, side: window.__HL.S.flags.side }));
assert.equal(after.x, before.x); assert.equal(after.y, before.y); assert.equal(after.credits, before.credits);
assert.equal(after.relays.docks, true); assert.equal(after.ended, 'open'); assert.equal(after.side, 2);
assert.equal(await H(() => document.getElementById('mission-title').textContent), 'THE CITY IS YOURS');

// 15. return to title via ending overlay & start new run resets
await page.evaluate(() => window.__HL.debugTriggerEnding('true'));
await page.waitForTimeout(150);
assert.ok((await H(() => document.querySelector('.ending-title').textContent)).includes('HALF//LIGHT'));
await page.screenshot({ path: shot('g-ending-true.png') });
await page.keyboard.press('2'); await page.waitForTimeout(350);
assert.equal(await H(() => window.__HL.mode), 'title');
assert.equal(await H(() => window.__HL.S.player.x), 15);
// resume exists (saved state)
assert.equal(await H(() => document.getElementById('btn-resume').hidden), false);
await page.waitForTimeout(100);
await page.screenshot({ path: shot('g-title-resume.png') });
// Enter resumes when a save exists; N starts a new run
assert.ok((await H(() => document.getElementById('btn-start').textContent)).includes('NEW RUN'));
await page.keyboard.press('n'); await page.waitForTimeout(250);
st = await H(() => ({ mode: window.__HL.mode, relays: window.__HL.S.relays, credits: window.__HL.S.credits, echoes: Object.keys(window.__HL.S.echoes).length, ended: window.__HL.S.flags.ended }));
assert.equal(st.mode, 'play'); assert.equal(st.ended, null); assert.equal(st.credits, 10); assert.equal(st.echoes, 0); assert.equal(st.relays.capsule, false);

assert.deepEqual(errors, [], 'no page errors');
console.log('GAMEPLAY_OK');
await browser.close();

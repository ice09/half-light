// Signal Feed extension: pre-rendered SVG scene card, idle telemetry, overlay
// deferral, runtime registration/sanitizing, and future remote endpoint seam.
import { launch, url, shot } from './_pw.mjs';
import assert from 'node:assert/strict';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('[pageerror]', e.message); });
const H = (expr, arg) => page.evaluate(expr, arg);

await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(400);
assert.equal(await H(() => window.__HL.mode), 'title');
assert.equal(await H(() => window.HALF_LIGHT_ART.scenes.length), 13, '13 pre-rendered scenes');

await page.keyboard.press('Enter'); await page.waitForTimeout(350);
let s = await H(() => ({
  mode: window.__HL.mode, card: document.getElementById('signal-card').dataset.mode,
  scene: window.HALF_LIGHT_ART.current, caption: document.getElementById('sc-foot').textContent,
  badge: document.getElementById('sc-badge').textContent,
  hasSvg: !!document.querySelector('#sc-art svg'), viewBox: document.querySelector('#sc-art svg')?.getAttribute('viewBox'),
  idleHidden: document.getElementById('sc-idle').hidden, artHidden: document.getElementById('sc-art').hidden,
}));
assert.equal(s.mode, 'play'); assert.equal(s.card, 'art'); assert.equal(s.scene, 'sector-capsule');
assert.ok(s.caption.includes('CAPSULE ROW')); assert.equal(s.badge, 'SECTOR');
assert.equal(s.hasSvg, true); assert.equal(s.viewBox, '0 0 240 132');
assert.equal(s.idleHidden, true); assert.equal(s.artHidden, false);

// Wide screens give the art a real docked column and leave the main grid on the left.
const dock = await H(() => {
  const c = document.getElementById('signal-card').getBoundingClientRect();
  const st = document.querySelector('.sc-stage').getBoundingClientRect();
  const g = document.getElementById('grid').getBoundingClientRect();
  const v = document.getElementById('viewport').getBoundingClientRect();
  const sb = document.getElementById('statusbar').getBoundingClientRect();
  const sbEl = document.getElementById('statusbar');
  const visibleStats = [...sbEl.querySelectorAll('.stat')].filter(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 10).length;
  return {
    cardW: c.width, stageH: st.height, gap: c.left - g.right, topGap: c.top - v.top, rightGap: v.right - c.right,
    inDock: sbEl.closest('.art-dock') === document.getElementById('art-dock'),
    sbBelow: sb.top - c.bottom, sbW: sb.width, visibleStats,
  };
});
assert.ok(dock.cardW >= 290, 'docked art card is large: ' + dock.cardW);
assert.ok(dock.stageH >= 150, 'docked art stage is large: ' + dock.stageH);
assert.ok(dock.gap > 0, 'main screen sits left of the art column: ' + JSON.stringify(dock));
assert.ok(dock.topGap < 40, 'art sits in the upper-right corner: ' + dock.topGap);
assert.ok(dock.rightGap > 5 && dock.rightGap < 40, 'art hugs the right edge: ' + dock.rightGap);
assert.equal(dock.inDock, true, 'statistics from the upper bar moved into the art dock');
assert.ok(dock.sbBelow >= 4 && dock.sbBelow < 24, 'statistics sit directly below the art: ' + dock.sbBelow);
assert.ok(Math.abs(dock.sbW - dock.cardW) < 2, 'stats match the art width');
assert.equal(dock.visibleStats, 7, 'all seven stats stay visible');

// The scene stays on screen until the next event (no idle timeout).
await page.waitForTimeout(1100);
s = await H(() => ({ mode: window.HALF_LIGHT_ART.mode, scene: window.HALF_LIGHT_ART.current, card: document.getElementById('signal-card').dataset.mode }));
assert.equal(s.mode, 'art'); assert.equal(s.scene, 'sector-capsule'); assert.equal(s.card, 'art');

// Idle telemetry is still available (initial state / HALF_LIGHT_ART.idle()).
await H(() => window.HALF_LIGHT_ART.idle()); await page.waitForTimeout(80);
s = await H(() => ({
  card: document.getElementById('signal-card').dataset.mode, current: window.HALF_LIGHT_ART.current,
  name: document.getElementById('sc-name').textContent, desc: document.getElementById('sc-desc').textContent,
  meta: document.querySelector('.sc-meta').textContent, foot: document.getElementById('sc-foot').textContent,
  badge: document.getElementById('sc-badge').textContent, idleHidden: document.getElementById('sc-idle').hidden,
  artHidden: document.getElementById('sc-art').hidden, artSvg: !!document.querySelector('#sc-art svg'),
}));
assert.equal(s.card, 'idle'); assert.equal(s.current, null); assert.equal(s.name, 'CAPSULE ROW');
assert.ok(s.desc.length > 4); assert.ok(s.meta.includes('015') && s.meta.includes('34%'));
assert.equal(s.badge, 'IDLE'); assert.ok(s.foot.includes('AWAITING SIGNAL'));
assert.equal(s.idleHidden, false); assert.equal(s.artHidden, true); assert.equal(s.artSvg, false);

// Entering a new sector triggers its SVG.
await H(() => window.__HL.debugTeleport(95, 90, 'down')); await page.waitForTimeout(260);
s = await H(() => ({
  scene: window.HALF_LIGHT_ART.current, caption: document.getElementById('sc-foot').textContent,
  badge: document.getElementById('sc-badge').textContent, svg: !!document.querySelector('#sc-art svg'),
}));
assert.equal(s.scene, 'sector-bazaar'); assert.ok(s.caption.includes('NIGHT BAZAAR'));
assert.equal(s.badge, 'SECTOR'); assert.equal(s.svg, true);

// German live-switch updates idle telemetry and art labels.
await H(() => { window.HALF_LIGHT_ART.idle(); window.__HL.setLang('de'); }); await page.waitForTimeout(120);
s = await H(() => ({
  label: document.getElementById('sc-label').textContent, badge: document.getElementById('sc-badge').textContent,
  name: document.getElementById('sc-name').textContent, foot: document.getElementById('sc-foot').textContent,
  staticTxt: document.getElementById('sc-static').textContent, idx: document.getElementById('sc-idx').textContent,
}));
assert.equal(s.label, 'SIGNAL-FEED'); assert.equal(s.badge, 'RUHE'); assert.equal(s.name, 'NACHTBASAR');
assert.ok(s.foot.includes('WARTE AUF SIGNAL')); assert.ok(s.staticTxt.includes('RAUSCHEN')); assert.ok(s.idx.includes('SEKTOR 05'));

// Overlay interactions queue the scene and reveal it when the modal closes.
await H(() => window.__HL.debugTeleport(36, 83, 'up')); await page.waitForTimeout(180);
await H(() => window.HALF_LIGHT_ART.idle()); await page.waitForTimeout(60);
await page.keyboard.press('e'); await page.waitForTimeout(220);
s = await H(() => ({ overlay: window.__HL.overlay?.type, mode: window.HALF_LIGHT_ART.mode, pending: window.__HL.signal.pending?.id }));
assert.equal(s.overlay, 'vending'); assert.equal(s.mode, 'idle'); assert.equal(s.pending, 'interact-vending');
await page.keyboard.press('Escape'); await page.waitForTimeout(240);
s = await H(() => ({
  overlay: window.__HL.overlay, mode: window.HALF_LIGHT_ART.mode, scene: window.HALF_LIGHT_ART.current,
  caption: document.getElementById('sc-foot').textContent, badge: document.getElementById('sc-badge').textContent,
  label: document.getElementById('sc-art').getAttribute('aria-label'), svg: !!document.querySelector('#sc-art svg'),
}));
assert.equal(s.overlay, null); assert.equal(s.mode, 'art'); assert.equal(s.scene, 'interact-vending');
assert.ok(s.caption.includes('AUTOMATEN-LINK')); assert.equal(s.badge, 'KONTAKT'); assert.equal(s.label, 'AUTOMATEN-LINK'); assert.equal(s.svg, true);
await page.screenshot({ path: shot('signal-art.png') });

// Immediate interaction (ambient NPC, no overlay) swaps the card right away.
const spot = await H(() => {
  const H = window.__HL, n = H.NPCS.kim;
  for (const [dx, dy, dir] of [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]) {
    if (H.isWalkable(n.x + dx, n.y + dy)) return { x: n.x + dx, y: n.y + dy, dir };
  }
  return null;
});
assert.ok(spot, 'walkable tile near Old Kim');
await H(({ x, y, dir }) => { window.__HL.debugTeleport(x, y, dir); window.HALF_LIGHT_ART.idle(); }, spot); await page.waitForTimeout(120);
await page.keyboard.press('e'); await page.waitForTimeout(200);
s = await H(() => ({ overlay: window.__HL.overlay, scene: window.HALF_LIGHT_ART.current, caption: document.getElementById('sc-foot').textContent, badge: document.getElementById('sc-badge').textContent }));
assert.equal(s.overlay, null); assert.equal(s.scene, 'interact-npc'); assert.ok(s.caption.includes('DIALOGKANAL')); assert.equal(s.badge, 'KONTAKT');

// Echo pickup queues its scene behind the archive modal.
await H(() => { window.HALF_LIGHT_ART.idle(); window.__HL.debugCollectEcho('e1'); }); await page.waitForTimeout(160);
assert.equal(await H(() => window.__HL.overlay?.type), 'echo');
assert.equal(await H(() => window.__HL.signal.pending?.id), 'interact-echo');
await page.keyboard.press('Escape'); await page.waitForTimeout(180);
assert.equal(await H(() => window.HALF_LIGHT_ART.current), 'interact-echo');

// Runtime registration is sanitized; scripts/handlers are stripped.
s = await H(() => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 132"><script>window.__pwned=1</script><rect width="240" height="132" fill="#123456" onclick="window.__pwned=2"/><circle cx="120" cy="66" r="24" fill="#ffd08a"/></svg>';
  const ok = window.HALF_LIGHT_ART.register('ext-live', svg);
  window.HALF_LIGHT_ART.show('ext-live');
  return {
    ok, scene: window.HALF_LIGHT_ART.current, caption: document.getElementById('sc-foot').textContent,
    code: document.getElementById('sc-code').textContent, scripted: !!document.querySelector('#sc-art script'),
    handler: !!document.querySelector('#sc-art [onclick]'), fill: document.querySelector('#sc-art rect')?.getAttribute('fill'),
    pwned: window.__pwned || 0,
  };
});
assert.equal(s.ok, true); assert.equal(s.scene, 'ext-live'); assert.equal(s.code, 'ext');
assert.ok(s.caption.includes('EXT LIVE')); assert.equal(s.scripted, false); assert.equal(s.handler, false);
assert.equal(s.fill, '#123456'); assert.equal(s.pwned, 0);
assert.equal(await H(() => window.HALF_LIGHT_ART.register('bad', '<div>nope</div>')), false);

// Future endpoint seam: a remote SVG replaces the pre-rendered art when available.
await page.route('https://art.example/**', route => route.fulfill({
  status: 200, contentType: 'image/svg+xml',
  body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 132"><rect id="remote-test" width="240" height="132" fill="#abcdef"/></svg>',
}));
s = await H(async () => {
  window.HALF_LIGHT_ART.setEndpoint('https://art.example/art/{id}');
  window.HALF_LIGHT_ART.show('sector-capsule');
  await new Promise(r => setTimeout(r, 180));
  return { ep: window.HALF_LIGHT_ART.endpoint, remote: !!document.querySelector('#sc-art #remote-test'), fill: document.querySelector('#sc-art #remote-test')?.getAttribute('fill'), scene: window.HALF_LIGHT_ART.current };
});
assert.equal(s.ep, 'https://art.example/art/{id}'); assert.equal(s.remote, true); assert.equal(s.fill, '#abcdef'); assert.equal(s.scene, 'sector-capsule');

// If the endpoint fails, the bundled pre-rendered SVG remains as fallback.
await page.unroute('https://art.example/**');
await page.route('https://art.example/**', route => route.abort());
s = await H(async () => {
  window.HALF_LIGHT_ART.show('sector-bazaar');
  await new Promise(r => setTimeout(r, 160));
  return { scene: window.HALF_LIGHT_ART.current, svg: !!document.querySelector('#sc-art svg'), remote: !!document.querySelector('#sc-art #remote-test'), caption: document.getElementById('sc-foot').textContent };
});
assert.equal(s.scene, 'sector-bazaar'); assert.equal(s.svg, true); assert.equal(s.remote, false); assert.ok(s.caption.includes('NACHTBASAR'));

// Every bundled scene sanitizes and renders as an inline SVG.
const badScenes = await H(async () => {
  window.HALF_LIGHT_ART.setEndpoint('');
  const bad = [];
  for (const id of window.HALF_LIGHT_ART.scenes) {
    window.HALF_LIGHT_ART.show(id);
    await new Promise(r => setTimeout(r, 0));
    const svg = document.querySelector('#sc-art svg');
    if (!svg || svg.getAttribute('viewBox') !== '0 0 240 132') bad.push(id);
  }
  return bad;
});
assert.deepEqual(badScenes, []);

// Common laptop viewport still gets the docked layout, with everything fitting inside the view.
await page.setViewportSize({ width: 1366, height: 650 }); await page.waitForTimeout(250);
let resp = await H(() => {
  const c = document.getElementById('signal-card').getBoundingClientRect();
  const v = document.getElementById('viewport').getBoundingClientRect();
  const sb = document.getElementById('statusbar').getBoundingClientRect();
  return {
    inDock: !!document.getElementById('statusbar').closest('.art-dock'), parent: document.getElementById('statusbar').parentElement.id,
    cardW: c.width, fits: sb.bottom <= v.bottom + 1 && c.top >= v.top - 1, sbBelow: sb.top - c.bottom,
  };
});
assert.equal(resp.inDock, true); assert.equal(resp.parent, 'status-dock');
assert.ok(resp.cardW >= 270, 'laptop dock card still large: ' + resp.cardW);
assert.equal(resp.fits, true, 'docked art + stats fit inside a 1366x650 viewport: ' + JSON.stringify(resp));
assert.ok(resp.sbBelow >= 3, 'stats remain below the art on laptop viewports');

// Narrowing below the dock breakpoint returns the stats to the top bar; widening docks them again.
await page.setViewportSize({ width: 900, height: 650 }); await page.waitForTimeout(250);
resp = await H(() => ({
  inDock: !!document.getElementById('statusbar').closest('.art-dock'),
  parent: document.getElementById('statusbar').parentElement.id || document.getElementById('statusbar').parentElement.className,
}));
assert.equal(resp.inDock, false); assert.equal(resp.parent, 'app');
await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(250);
resp = await H(() => ({ inDock: !!document.getElementById('statusbar').closest('.art-dock') }));
assert.equal(resp.inDock, true);

assert.deepEqual(errors, []);
console.log('SIGNAL_ART_OK');
await browser.close();

import { launch, url, shot } from './_pw.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(300);
const res = await page.evaluate(() => {
  const HL = window.__HL, { W, H, SOL, HAZ, NODES, RELAYS, NPCS, VENDING, ECHOES, TOWER, NODE, RELAY } = HL;
  const blocked = (x, y) => x < 0 || y < 0 || x >= W || y >= H || SOL[y * W + x] || !!HL.isLockedEntity(x, y);
  const seen = new Uint8Array(W * H), q = [[15, 90]];
  seen[90 * W + 15] = 1;
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (blocked(nx, ny) || seen[ny * W + nx]) continue;
      seen[ny * W + nx] = 1; q.push([nx, ny]);
    }
  }
  const reach = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !!seen[y * W + x];
  const adjReach = (x, y) => [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => reach(x + dx, y + dy));
  const report = {};
  report.reachedTiles = q.length;
  report.relays = RELAYS.map(r => ({ id: r.id, at: [r.x, r.y], solid: !!SOL[r.y * W + r.x], locked: !!HL.isLockedEntity(r.x, r.y), adj: adjReach(r.x, r.y) }));
  report.npcs = Object.entries(NPCS).map(([id, n]) => ({ id, at: [n.x, n.y], solid: !!SOL[n.y * W + n.x], adj: adjReach(n.x, n.y) }));
  report.vending = VENDING.map(v => ({ id: v.id, at: [v.x, v.y], solid: !!SOL[v.y * W + v.x], adj: adjReach(v.x, v.y) }));
  report.tower = { at: [TOWER.x, TOWER.y], solid: !!SOL[TOWER.y * W + TOWER.x], adj: adjReach(TOWER.x, TOWER.y) };
  report.nodes = NODES.map(n => ({ id: n.id, at: [n.x, n.y], walk: reach(n.x, n.y), solid: !!SOL[n.y * W + n.x], locked: !!HL.isLockedEntity(n.x, n.y) }));
  report.echoes = ECHOES.map(e => ({ id: e.id, title: e.title, at: [e.x, e.y], reach: reach(e.x, e.y), solid: !!SOL[e.y * W + e.x], kind: HL.KIND[e.y * W + e.x] }));
  let haz = 0; const hazList = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (HAZ[y * W + x]) { haz++; hazList.push([x, y]); }
  report.hazCount = haz; report.hazSample = hazList.slice(0, 10);
  // vault blink check: from floor adjacent north, facing down
  const vx = 55, vy = 101;
  report.vaultNeighbors = [[55,97,'down'],[55,105,'up'],[50,101,'right'],[60,101,'left']].map(([x,y,d]) => {
    const dx = d === 'right' ? 1 : d === 'left' ? -1 : 0, dy = d === 'down' ? 1 : d === 'up' ? -1 : 0;
    let best = null, valid = reach(x, y) && !blocked(x, y);
    for (let k = 1; k <= 6; k++) { const nx = x + dx * k, ny = y + dy * k; if (!blocked(nx, ny)) best = [nx, ny]; }
    return { from: [x, y], dir: d, reachable: valid, landing: best, ok: !!best && best[0] >= 54 && best[0] <= 56 && best[1] >= 100 && best[1] <= 102 };
  });
  return report;
});
console.log(JSON.stringify(res, null, 1));
await browser.close();

// German switch + self-modification loop: mock daemon, _v1 redirect, auto-resume,
// auto milestone trigger, cumulative _v2.
import { launch, url as fileUrl, shot } from './_pw.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const ROOT = dirname(fileURLToPath(import.meta.url)) + '/..';
const tempRoot = '/tmp/opencode';
mkdirSync(tempRoot, { recursive: true });
const repoFingerprint = () => JSON.stringify({
  versions: readdirSync(ROOT).filter(n => /^_v[0-9]+$/.test(n)).sort(),
  lineage: existsSync(join(ROOT, 'lineage.json')) ? readFileSync(join(ROOT, 'lineage.json'), 'utf8') : null,
});
const repoBefore = repoFingerprint();
const work = mkdtempSync(join(tempRoot, 'hl-evo-test-'));
cpSync(join(ROOT, 'server.mjs'), join(work, 'server.mjs'));
cpSync(join(ROOT, 'index.html'), join(work, 'index.html'));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const srv = spawn(process.execPath, ['server.mjs'], {
  cwd: work,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', EVOLVE_MOCK: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
srv.stdout.on('data', d => { serverLog += d; });
srv.stderr.on('data', d => { serverLog += d; });

async function waitReady() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(base + '/'); if (r.ok) return; } catch (e) {}
    await new Promise(r => setTimeout(r, 80));
  }
  throw new Error('server did not start: ' + serverLog);
}

let browser;
try {
  await waitReady();
  let r = await fetch(base + '/api/evolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status' }) });
  let st = await r.json();
  assert.equal(r.status, 200); assert.equal(st.ok, true); assert.equal(st.version, 0); assert.equal(st.nextVersion, 1);
  assert.ok(st.model.includes('deepseek'), 'daemon configured with DeepSeek model');
  r = await fetch(base + '/api/evolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'evolve', trigger: 'bad trigger!' }) });
  assert.equal(r.status, 400);
  assert.equal((await fetch(base + '/nope')).status, 404);

  browser = await launch();

  // --- standalone file://: EN/DE switch, persistence, offline EVO note ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(fileUrl, { waitUntil: 'load' }); await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => window.__HL.mode), 'title');
    await page.click('#title-lang'); await page.waitForTimeout(180);
    const de = await page.evaluate(() => ({
      lang: window.__HL.lang, html: document.documentElement.lang,
      start: document.getElementById('btn-start').textContent,
      blurb: document.querySelector('.title-blurb').textContent,
      titleLang: document.getElementById('title-lang').textContent,
      sectorLabel: document.querySelector('.stat i').textContent,
      stored: localStorage.getItem('halflight.lang'),
      title: document.title,
    }));
    assert.equal(de.lang, 'de'); assert.equal(de.html, 'de'); assert.equal(de.stored, 'de');
    assert.ok(de.start.includes('EINKLINKEN'));
    assert.ok(de.blurb.includes('Vor drei Nächten'));
    assert.ok(de.titleLang.includes('ENGLISH'));
    assert.ok(de.sectorLabel.includes('SEKTOR'));
    assert.ok(de.title.includes('Open World im Terminalformat'));
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => window.__HL.lang), 'de');
    await page.click('#title-lang'); await page.waitForTimeout(180);
    assert.equal(await page.evaluate(() => window.__HL.lang), 'en');
    assert.ok((await page.evaluate(() => document.getElementById('btn-start').textContent)).includes('JACK IN'));
    await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__HL.mode), 'play');
    await page.keyboard.press('v'); await page.waitForTimeout(180);
    const off = await page.evaluate(() => ({
      type: window.__HL.overlay?.type,
      title: document.querySelector('.evo-title')?.textContent,
      note: document.getElementById('evo-daemon-note')?.textContent,
    }));
    assert.equal(off.type, 'evo-request');
    assert.equal(off.title, 'REWRITE THE CITY');
    assert.ok(off.note.includes('server.mjs'));
    assert.deepEqual(errors, []);
    await page.close();
  }

  // --- daemon flow: manual evolve -> _v1 auto-resume -> language -> auto first_relay -> _v2 ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/', { waitUntil: 'load' }); await page.waitForTimeout(350);
    await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__HL.mode), 'play');

    await page.evaluate(() => {
      const H = window.__HL;
      H.S.credits = 77; H.S.flags.metMama = true;
      H.debugTeleport(95, 90, 'down');
    });
    await page.waitForTimeout(100);

    await page.keyboard.press('v'); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__HL.overlay?.type), 'evo-request');
    await page.fill('#evo-directive', 'Make it rain neon.');
    await page.waitForTimeout(80);
    const preview = await page.evaluate(() => document.getElementById('evo-prompt-preview').textContent);
    assert.ok(preview.includes('Make it rain neon.'));
    assert.ok(preview.includes('Player state'));
    assert.ok(preview.includes('_v1'));
    await page.waitForFunction(() => document.getElementById('evo-daemon-state')?.textContent.includes('ONLINE'), null, { timeout: 5000 });
    await page.click('#overlay-card .choices .choice-btn.primary');
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.__HL.overlay?.type), 'evo-run');
    await page.waitForURL(/_v1\/\?evo=1$/, { timeout: 15000 });
    await page.waitForTimeout(800);

    const v1 = await page.evaluate(() => ({
      url: location.pathname + location.search, mode: window.__HL.mode, version: window.__HL.evo.version,
      manifest: window.__HL_EVOLUTION, credits: window.__HL.S.credits, met: window.__HL.S.flags.metMama,
      x: window.__HL.S.player.x, y: window.__HL.S.player.y,
      ticker: document.getElementById('ticker').textContent,
      evoBtn: document.getElementById('btn-evolve').textContent,
      atmo: document.getElementById('evo-mock-atmos')?.className || '',
      log: document.getElementById('log').textContent,
    }));
    assert.equal(v1.url, '/_v1/?evo=1'); assert.equal(v1.mode, 'play');
    assert.equal(v1.version, 1); assert.equal(v1.manifest.version, 1); assert.equal(v1.manifest.dir, '_v1');
    assert.equal(v1.manifest.lineage.length, 1); assert.equal(v1.manifest.lineage[0].name, 'ACID DAWN');
    assert.equal(v1.credits, 77); assert.equal(v1.met, true); assert.equal(v1.x, 95); assert.equal(v1.y, 90);
    assert.ok(v1.ticker.includes('ACID DAWN'), 'mutation ticker active: ' + v1.ticker);
    assert.ok(v1.evoBtn.includes('v1'), 'version badge: ' + v1.evoBtn);
    assert.ok(v1.atmo.includes('acid'), 'mock layer DOM + CSS active');
    assert.ok(v1.log.includes('ACID DAWN'), 'mock layer logs through HALF_LIGHT_EVO');

    await page.screenshot({ path: shot('evolution.png') });

    await page.click('#btn-lang'); await page.waitForTimeout(280);
    const v1de = await page.evaluate(() => ({
      lang: window.__HL.lang, ticker: document.getElementById('ticker').textContent,
      stored: localStorage.getItem('halflight.lang'), label: document.querySelector('.stat i').textContent,
    }));
    assert.equal(v1de.lang, 'de'); assert.equal(v1de.stored, 'de');
    assert.ok(v1de.ticker.includes('SÄUREMORGEN'), 'manifest ticker switches language: ' + v1de.ticker);
    assert.equal(v1de.label, 'SEKTOR');

    // first relay milestone -> automatic evolution -> cumulative _v2
    await page.evaluate(() => window.__HL.debugActivateRelay('capsule'));
    await page.waitForURL(/_v2\/\?evo=1$/, { timeout: 20000 });
    await page.waitForTimeout(800);
    const v2 = await page.evaluate(() => ({
      url: location.pathname + location.search, mode: window.__HL.mode, version: window.__HL.evo.version,
      names: window.__HL_EVOLUTION.lineage.map(x => x.name),
      ticker: document.getElementById('ticker').textContent,
      credits: window.__HL.S.credits, relay: window.__HL.S.relays.capsule,
      auto: window.__HL.S.flags.evoAuto, lang: window.__HL.lang,
      atmo: document.getElementById('evo-mock-atmos')?.className || '',
      scripts: [...document.querySelectorAll('script[data-evo-version]')].map(s => s.dataset.evoVersion),
      cssLen: document.getElementById('hl-evolution-css')?.textContent.length || 0,
      evoBtn: document.getElementById('btn-evolve').textContent,
    }));
    assert.equal(v2.url, '/_v2/?evo=1'); assert.equal(v2.mode, 'play');
    assert.equal(v2.version, 2); assert.deepEqual(v2.names, ['ACID DAWN', 'MONO STATIC']);
    assert.ok(v2.ticker.includes('MONORAUSCHEN'), 'cumulative German ticker: ' + v2.ticker);
    assert.equal(v2.credits, 102, 'credits survive relay reward + redirect');
    assert.equal(v2.relay, true); assert.equal(v2.auto.first_relay, true);
    assert.equal(v2.lang, 'de'); assert.ok(v2.evoBtn.includes('v2'));
    assert.ok(v2.atmo.includes('mono'));
    assert.deepEqual(v2.scripts, ['1', '2']); assert.ok(v2.cssLen > 1500, 'cumulative CSS embedded');

    assert.ok(existsSync(join(work, '_v1', 'index.html')));
    assert.ok(existsSync(join(work, '_v2', 'index.html')));
    assert.ok(existsSync(join(work, 'lineage.json')));
    const html1 = readFileSync(join(work, '_v1', 'index.html'), 'utf8');
    assert.ok(html1.includes('window.__HL_EVOLUTION=') && html1.includes('hl-evolution-css'));
    assert.equal(repoFingerprint(), repoBefore, 'repo versions and lineage untouched by temp test');

    // reloading ?evo=1 auto-resumes the saved state again
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(550);
    const resumed = await page.evaluate(() => ({
      mode: window.__HL.mode, version: window.__HL.evo.version,
      credits: window.__HL.S.credits, lang: window.__HL.lang, relay: window.__HL.S.relays.capsule,
    }));
    assert.equal(resumed.mode, 'play'); assert.equal(resumed.version, 2);
    assert.equal(resumed.credits, 102); assert.equal(resumed.lang, 'de'); assert.equal(resumed.relay, true);
    assert.deepEqual(errors, []);
    await page.close();
  }

  console.log('EVOLUTION_OK');
} catch (e) {
  console.error('server log:\n' + serverLog);
  throw e;
} finally {
  if (browser) await browser.close().catch(() => {});
  try { srv.kill('SIGTERM'); } catch (e) {}
  await new Promise(r => setTimeout(r, 120));
  try { srv.kill('SIGKILL'); } catch (e) {}
  rmSync(work, { recursive: true, force: true });
}

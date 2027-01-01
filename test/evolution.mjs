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
    const offVer = await page.evaluate(() => ({
      type: window.__HL.overlay?.type,
      title: document.querySelector('.evo-title')?.textContent,
      rows: [...document.querySelectorAll('.evo-ver')].map(x => x.textContent),
      auto: document.querySelector('[data-evo-auto]')?.textContent,
    }));
    assert.equal(offVer.type, 'evo-versions');
    assert.equal(offVer.title, 'VERSIONS OF VESPER-9');
    assert.ok(offVer.rows.length >= 1 && offVer.rows.join(' ').includes('BASE INDEX'), 'base version listed offline');
    assert.ok(offVer.auto.includes('AUTO-EVOLVE: ON'));
    await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(150);
    const off = await page.evaluate(() => ({
      type: window.__HL.overlay?.type,
      title: document.querySelector('.evo-title')?.textContent,
      note: document.getElementById('evo-daemon-note')?.textContent,
    }));
    assert.equal(off.type, 'evo-request');
    assert.equal(off.title, 'REWRITE THE CITY');
    assert.ok(off.note.includes('server.mjs'));
    // N on a running game wipes all local data and starts a fresh run.
    await page.keyboard.press('Escape'); await page.waitForTimeout(120);
    await page.evaluate(() => { localStorage.setItem('debug.junk', 'x'); localStorage.setItem('halflight.lang', 'de'); });
    await page.keyboard.press('n'); await page.waitForTimeout(250);
    const wipeOffline = await page.evaluate(() => ({ mode: window.__HL.mode, lang: window.__HL.lang, junk: localStorage.getItem('debug.junk'), langKey: localStorage.getItem('halflight.lang'), credits: window.__HL.S.credits }));
    assert.equal(wipeOffline.mode, 'play'); assert.equal(wipeOffline.lang, 'en');
    assert.equal(wipeOffline.junk, null); assert.equal(wipeOffline.langKey, null); assert.equal(wipeOffline.credits, 10);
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
    assert.equal(await page.evaluate(() => window.__HL.overlay?.type), 'evo-versions');
    await page.waitForFunction(() => document.getElementById('evo-daemon-state')?.textContent.includes('ONLINE'), null, { timeout: 5000 });
    assert.ok((await page.locator('#evo-ver-list').textContent()).includes('BASE INDEX'));
    await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__HL.overlay?.type), 'evo-request');
    await page.fill('#evo-directive', 'Make it rain neon.');
    await page.waitForTimeout(80);
    const preview = await page.evaluate(() => document.getElementById('evo-prompt-preview').textContent);
    assert.ok(preview.includes('Make it rain neon.'));
    assert.ok(preview.includes('Player state'));
    assert.ok(preview.includes('_v1'));
    assert.ok(preview.includes('Narrative goal') && /quest|character|dialogue/i.test(preview), 'prompt steers mutations toward story/quests/characters');
    assert.ok(preview.includes('css <= 5000 chars') && preview.includes('js <= 9000 chars'));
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

    // First relay no longer forces an evolution when the random roll fails.
    await page.evaluate(() => {
      const ev = window.__HL.evo;
      ev.autoOn = true; ev.autoRng = () => 0.99;
      ev.autoState.cooldownUntil = 0; ev.autoState.lastEvolveAt = 0; ev.autoState.pending = null;
      window.__HL.debugActivateRelay('capsule');
    });
    await page.waitForTimeout(650);
    let autoCheck = await page.evaluate(() => ({
      overlay: window.__HL.overlay?.type || null,
      pending: JSON.parse(localStorage.getItem('halflight.autoevo.v1') || '{}').pending || null,
      path: location.pathname, relay: window.__HL.S.relays.capsule,
    }));
    assert.equal(autoCheck.overlay, null, 'no forced auto-evolution after first relay');
    assert.equal(autoCheck.pending, null);
    assert.equal(autoCheck.path, '/_v1/'); assert.equal(autoCheck.relay, true);

    // A random dialogue pulse asks a question; answering yes triggers _v2.
    await page.evaluate(() => {
      const ev = window.__HL.evo;
      ev.autoRng = () => 0;
      ev.autoState.cooldownUntil = 0; ev.autoState.lastEvolveAt = 0; ev.autoState.pending = null;
      window.__HL.debugTalk('k0');
    });
    await page.waitForTimeout(180);
    assert.equal(await page.evaluate(() => window.__HL.overlay?.type), 'dialogue');
    await page.keyboard.press('Escape'); await page.waitForTimeout(950);
    await page.waitForFunction(() => window.__HL.overlay?.type === 'auto-question', null, { timeout: 3000 });
    const ask = await page.evaluate(() => ({
      title: document.querySelector('.evo-title')?.textContent || '',
      body: document.querySelector('.evo-lede')?.textContent || '',
      stored: JSON.parse(localStorage.getItem('halflight.autoevo.v1') || '{}').pending,
      choices: [...document.querySelectorAll('#overlay-card .choice-btn')].map(x => x.textContent),
    }));
    assert.ok(ask.title.includes('EIN NAME BLEIBT IM RAUSCHEN'), 'localized random auto question: ' + ask.title);
    assert.ok(ask.body.includes('K-0'));
    assert.equal(ask.stored?.trigger, 'auto_dialogue');
    assert.ok(ask.choices.some(x => x.includes('LASS DIE STADT')) && ask.choices.some(x => x.includes('NOCH NICHT')));
    await page.click('#overlay-card .choices .choice-btn.primary');
    await page.waitForURL(/_v2\/\?evo=1$/, { timeout: 20000 });
    await page.waitForTimeout(800);
    const v2 = await page.evaluate(() => ({
      url: location.pathname + location.search, mode: window.__HL.mode, version: window.__HL.evo.version,
      names: window.__HL_EVOLUTION.lineage.map(x => x.name),
      ticker: document.getElementById('ticker').textContent,
      credits: window.__HL.S.credits, relay: window.__HL.S.relays.capsule,
      triggers: window.__HL_EVOLUTION.lineage.map(x => x.trigger), lang: window.__HL.lang,
      autoState: JSON.parse(localStorage.getItem('halflight.autoevo.v1') || '{}'),
      atmo: document.getElementById('evo-mock-atmos')?.className || '',
      scripts: [...document.querySelectorAll('script[data-evo-version]')].map(s => s.dataset.evoVersion),
      cssLen: document.getElementById('hl-evolution-css')?.textContent.length || 0,
      evoBtn: document.getElementById('btn-evolve').textContent,
    }));
    assert.equal(v2.url, '/_v2/?evo=1'); assert.equal(v2.mode, 'play');
    assert.equal(v2.version, 2); assert.deepEqual(v2.names, ['ACID DAWN', 'MONO STATIC']);
    assert.ok(v2.ticker.includes('MONORAUSCHEN'), 'cumulative German ticker: ' + v2.ticker);
    assert.equal(v2.credits, 102, 'credits survive relay reward + redirect');
    assert.equal(v2.relay, true);
    assert.deepEqual(v2.triggers, ['manual', 'auto_dialogue'], 'auto layer records random trigger');
    assert.equal(v2.autoState.pending, null); assert.ok(v2.autoState.accepted >= 1); assert.ok(v2.autoState.cooldownUntil > Date.now());
    assert.equal(v2.lang, 'de'); assert.ok(v2.evoBtn.includes('v2'));
    assert.ok(v2.atmo.includes('mono'));
    assert.deepEqual(v2.scripts, ['1', '2']); assert.ok(v2.cssLen > 1500, 'cumulative CSS embedded');

    // Mutation API exposes derived district/counts and replays late 'start' listeners.
    const apiProbe = await page.evaluate(async () => {
      const evo = window.HALF_LIGHT_EVO;
      const before = { district: evo.api.district, relays: evo.api.relays, echoes: evo.api.echoes };
      let replayed = null;
      const off = evo.on('start', d => { replayed = d; });
      await new Promise(r => setTimeout(r, 180));
      off();
      return { before, replayed };
    });
    assert.equal(apiProbe.before.district, 'bazaar');
    assert.equal(apiProbe.before.relays, 1);
    assert.equal(apiProbe.before.echoes, 0);
    assert.equal(apiProbe.replayed?.replay, true);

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

    // V opens the version browser with details and links to existing builds.
    await page.keyboard.press('v'); await page.waitForTimeout(200);
    await page.waitForFunction(() => document.getElementById('evo-daemon-state')?.textContent.includes('ONLINE'), null, { timeout: 5000 });
    const vers = await page.evaluate(() => ({
      type: window.__HL.overlay?.type,
      title: document.querySelector('.evo-title')?.textContent,
      rows: [...document.querySelectorAll('.evo-ver')].map(el => ({
        ver: el.dataset.ver, cls: el.className, text: el.textContent.replace(/\s+/g, ' ').trim(),
        href: el.querySelector('a[data-open-ver]')?.getAttribute('href') || null,
      })),
      status: document.getElementById('evo-auto-status')?.textContent || '',
      daemon: document.getElementById('evo-daemon-state')?.textContent || '',
    }));
    assert.equal(vers.type, 'evo-versions');
    assert.equal(vers.title, 'VERSIONEN VON VESPER-9');
    assert.ok(vers.daemon.includes('_v2 → _v3'));
    assert.equal(vers.rows.length, 3, 'base + v1 + v2 rows');
    const row2 = vers.rows.find(x => x.ver === '2'), row1 = vers.rows.find(x => x.ver === '1'), rowBase = vers.rows.find(x => x.ver === '0');
    assert.ok(row2.cls.includes('is-current') && row2.text.includes('MONO STATIC') && row2.href === null);
    assert.ok(row1.href && /\/_v1\/\?evo=1$/.test(row1.href), 'v1 open link: ' + row1.href);
    assert.ok(row1.text.includes('ACID DAWN') && row1.text.includes('Zufallsimpuls') === false && row1.text.includes('manueller Umbau'));
    assert.ok(rowBase.href && /\?evo=1$/.test(rowBase.href) && rowBase.text.includes('BASIS INDEX'));
    assert.ok(/BEOBACHTET|ABKLINGZEIT|FRAGE/.test(vers.status));
    await page.click('#overlay-card [data-evo-auto]'); await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => localStorage.getItem('hl.evoAuto')), '0');
    await page.click('#overlay-card [data-evo-auto]'); await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => localStorage.getItem('hl.evoAuto')), '1');
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);

    // Answering no to a random pulse declines it, stores cooldown in localStorage and stays on _v2.
    await page.evaluate(() => {
      const ev = window.__HL.evo;
      ev.autoRng = () => 0; ev.autoOn = true;
      ev.autoState.cooldownUntil = 0; ev.autoState.lastEvolveAt = 0; ev.autoState.pending = null;
      window.__HL.debugActivateRelay('spire');
    });
    await page.waitForFunction(() => window.__HL.overlay?.type === 'auto-question', null, { timeout: 3000 });
    assert.ok((await page.locator('#overlay-card .evo-title').textContent()).includes('DAS RELAIS ANTWORTET'));
    await page.click('#overlay-card .choices .choice-btn:not(.primary)'); await page.waitForTimeout(250);
    const declined = await page.evaluate(() => ({
      overlay: window.__HL.overlay?.type || null, path: location.pathname,
      st: JSON.parse(localStorage.getItem('halflight.autoevo.v1') || '{}'),
    }));
    assert.equal(declined.overlay, null); assert.equal(declined.path, '/_v2/');
    assert.equal(declined.st.pending, null); assert.ok(declined.st.declined >= 1); assert.ok(declined.st.cooldownUntil > Date.now());

    // N wipes all local data and starts a clean run.
    await page.evaluate(() => { localStorage.setItem('debug.junk', 'stale'); localStorage.setItem('halflight.lang', 'de'); });
    await page.keyboard.press('n'); await page.waitForTimeout(350);
    const wiped = await page.evaluate(() => ({
      mode: window.__HL.mode, lang: window.__HL.lang, version: window.__HL.evo.version,
      credits: window.__HL.S.credits, relays: Object.values(window.__HL.S.relays).some(Boolean),
      junk: localStorage.getItem('debug.junk'), langKey: localStorage.getItem('halflight.lang'),
      autoKey: localStorage.getItem('hl.evoAuto'), autoStateKey: localStorage.getItem('halflight.autoevo.v1'),
      save: JSON.parse(localStorage.getItem('halflight.save.v1') || 'null'),
      autoOn: window.__HL.evo.autoOn, cooldown: window.__HL.evo.autoState.cooldownUntil,
      log: document.getElementById('log').textContent,
    }));
    assert.equal(wiped.mode, 'play'); assert.equal(wiped.lang, 'en'); assert.equal(wiped.version, 2);
    assert.equal(wiped.credits, 10); assert.equal(wiped.relays, false);
    assert.equal(wiped.junk, null); assert.equal(wiped.langKey, null); assert.equal(wiped.autoKey, null); assert.equal(wiped.autoStateKey, null);
    assert.equal(wiped.save?.credits, 10); assert.equal(wiped.autoOn, true); assert.equal(wiped.cooldown, 0);
    assert.ok(wiped.log.includes('All local data wiped'));

    // Opening the base index.html or an old version still targets the server's real next version.
    const html2 = readFileSync(join(work, '_v2', 'index.html'), 'utf8');
    const rootPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rootErrors = [];
    rootPage.on('pageerror', e => rootErrors.push(e.message));
    await rootPage.goto(base + '/', { waitUntil: 'load' }); await rootPage.waitForTimeout(350);
    await rootPage.keyboard.press('Enter'); await rootPage.waitForTimeout(300);
    await rootPage.keyboard.press('v'); await rootPage.waitForTimeout(200);
    await rootPage.waitForFunction(() => document.getElementById('evo-daemon-state')?.textContent.includes('ONLINE'), null, { timeout: 5000 });
    const verModal = await rootPage.evaluate(() => ({
      type: window.__HL.overlay?.type,
      head: document.querySelector('#overlay-card .mh-right')?.textContent || '',
      state: document.getElementById('evo-daemon-state')?.textContent || '',
      list: document.getElementById('evo-ver-list')?.textContent || '',
    }));
    assert.equal(verModal.type, 'evo-versions');
    assert.ok(verModal.head.includes('_v3') && !verModal.head.includes('_v1'), 'versions modal shows authoritative target: ' + verModal.head);
    assert.ok(verModal.state.includes('_v2 → _v3'), 'daemon state uses real lineage: ' + verModal.state);
    assert.ok(verModal.list.includes('ACID DAWN') && verModal.list.includes('MONO STATIC'), 'lineage loaded from server');
    await rootPage.click('#overlay-card .choices .choice-btn.primary'); await rootPage.waitForTimeout(200);
    await rootPage.waitForFunction(() => document.getElementById('evo-daemon-state')?.textContent.includes('ONLINE'), null, { timeout: 5000 });
    const modal = await rootPage.evaluate(() => ({
      type: window.__HL.overlay?.type,
      head: document.querySelector('#overlay-card .mh-right')?.textContent || '',
      hist: document.getElementById('evo-hist')?.textContent || '',
      preview: document.getElementById('evo-prompt-preview')?.textContent || '',
    }));
    assert.equal(modal.type, 'evo-request');
    assert.ok(modal.head.includes('_v3') && !modal.head.includes('_v1'), 'request modal shows authoritative target: ' + modal.head);
    assert.ok(modal.hist.includes('ACID DAWN') && modal.hist.includes('MONO STATIC'), 'request lineage loaded from server');
    assert.ok(modal.preview.includes('Next build: _v3/index.html'), 'prompt target matches server: ' + modal.preview.slice(0, 200));
    await rootPage.click('#overlay-card .choices .choice-btn.primary');
    await rootPage.waitForURL(/_v3\/\?evo=1$/, { timeout: 15000 });
    await rootPage.waitForTimeout(400);
    assert.equal(await rootPage.evaluate(() => window.__HL.evo.version), 3);
    assert.equal(readFileSync(join(work, '_v1', 'index.html'), 'utf8'), html1, '_v1 untouched');
    assert.equal(readFileSync(join(work, '_v2', 'index.html'), 'utf8'), html2, '_v2 untouched');
    assert.deepEqual(rootErrors, []);
    await rootPage.close();

    // An unexpected existing directory is skipped, not overwritten.
    mkdirSync(join(work, '_v4'));
    const sentinel4 = '<!doctype html><title>DO NOT TOUCH</title>';
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(work, '_v4', 'index.html'), sentinel4);
    r = await fetch(base + '/api/evolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'evolve', trigger: 'manual', directive: 'test' }) });
    const skip = await r.json();
    assert.equal(r.status, 200); assert.equal(skip.version, 5, 'existing _v4 is skipped: ' + JSON.stringify(skip));
    assert.equal(readFileSync(join(work, '_v4', 'index.html'), 'utf8'), sentinel4, 'existing _v4 untouched');
    assert.ok(existsSync(join(work, '_v5', 'index.html')));
    assert.deepEqual(errors, []);
    await page.close();
  }

  // --- startup with stale lineage + existing version dirs never overwrites them ---
  {
    const work2 = mkdtempSync(join(tempRoot, 'hl-evo-guard-'));
    const { writeFileSync } = await import('node:fs');
    cpSync(join(ROOT, 'server.mjs'), join(work2, 'server.mjs'));
    cpSync(join(ROOT, 'index.html'), join(work2, 'index.html'));
    mkdirSync(join(work2, '_v1')); mkdirSync(join(work2, '_v2'));
    writeFileSync(join(work2, '_v1', 'index.html'), 'SENTINEL_V1');
    writeFileSync(join(work2, '_v2', 'index.html'), 'SENTINEL_V2');
    writeFileSync(join(work2, 'lineage.json'), JSON.stringify({ nextVersion: 1, mutations: [], history: [] }));
    const port2 = await freePort();
    const base2 = `http://127.0.0.1:${port2}`;
    const srv2 = spawn(process.execPath, ['server.mjs'], {
      cwd: work2, env: { ...process.env, PORT: String(port2), HOST: '127.0.0.1', EVOLVE_MOCK: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      for (let i = 0; i < 100; i++) {
        try { const rr = await fetch(base2 + '/'); if (rr.ok) break; } catch (e) {}
        await new Promise(rr => setTimeout(rr, 80));
      }
      let rr = await fetch(base2 + '/api/evolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status' }) });
      let s2 = await rr.json();
      assert.equal(s2.nextVersion, 3, 'startup scan bumps past existing dirs: ' + JSON.stringify(s2));
      rr = await fetch(base2 + '/api/evolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'evolve', trigger: 'manual', directive: 'guard' }) });
      const e2 = await rr.json();
      assert.equal(rr.status, 200); assert.equal(e2.version, 3, 'stale lineage writes next free version: ' + JSON.stringify(e2));
      assert.equal(readFileSync(join(work2, '_v1', 'index.html'), 'utf8'), 'SENTINEL_V1');
      assert.equal(readFileSync(join(work2, '_v2', 'index.html'), 'utf8'), 'SENTINEL_V2');
      assert.ok(existsSync(join(work2, '_v3', 'index.html')));
    } finally {
      try { srv2.kill('SIGTERM'); } catch (e) {}
      await new Promise(rr => setTimeout(rr, 120));
      try { srv2.kill('SIGKILL'); } catch (e) {}
      rmSync(work2, { recursive: true, force: true });
    }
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

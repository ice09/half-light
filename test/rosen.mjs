// Rosen House (Sector 07): gated map block, referral quest, five NPCs and inner back-room gate.
import { launch, url } from './_pw.mjs';
import assert from 'node:assert/strict';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const H = (fn, arg) => page.evaluate(fn, arg);
await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(350);
await page.keyboard.press('Enter'); await page.waitForTimeout(350);

let s = await H(() => {
  const HL = window.__HL;
  return {
    districts: HL.DISTRICTS.map(d => d.id),
    npcs: Object.keys(HL.NPCS),
    gateSolid: !!HL.SOL[61 * HL.W + 184],
    gateCh: HL.CH[61 * HL.W + 184],
  };
});
assert.ok(s.districts.includes('rosen'));
for (const id of ['rachael', 'luba', 'eldon', 'isidore', 'pris']) assert.ok(s.npcs.includes(id), id + ' resident exists');
assert.equal(s.gateSolid, true); assert.equal(s.gateCh, '▤');

// The locked gate cannot be blinked past.
await H(() => window.__HL.debugTeleport(180, 61, 'right'));
await page.keyboard.press('q'); await page.waitForTimeout(160);
s = await H(() => ({ x: window.__HL.S.player.x, y: window.__HL.S.player.y }));
assert.ok(s.x <= 183, 'blink stops outside the locked Rosen House: ' + JSON.stringify(s));

// Interacting with the sealed gate explains the referral requirement.
await H(() => window.__HL.debugTeleport(183, 61, 'right')); await page.waitForTimeout(80);
assert.ok((await H(() => document.getElementById('vp-prompt-text').textContent)).includes('ROSEN GATE'));
await page.keyboard.press('e'); await page.waitForTimeout(160);
assert.equal(await H(() => window.__HL.overlay?.type), 'dialogue');
assert.ok(/ROSEN ASSOCIATION/.test(await H(() => document.getElementById('overlay-card').textContent)));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);

// Juno cannot give a referral before a relay is online; after one relay she can.
await H(() => window.__HL.debugTalk('juno')); await page.waitForTimeout(120);
await page.click('#overlay-card .choices .choice-btn:nth-child(2)'); await page.waitForTimeout(140);
s = await H(() => ({ pass: window.__HL.S.flags.rosen.pass, text: document.getElementById('overlay-card').textContent }));
assert.equal(s.pass, false); assert.ok(/Trägerrelais|carrier relay/i.test(s.text));
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(80);
await H(() => window.__HL.debugActivateRelay('capsule'));
await H(() => window.__HL.debugTalk('juno')); await page.waitForTimeout(120);
await page.click('#overlay-card .choices .choice-btn:nth-child(2)'); await page.waitForTimeout(160);
s = await H(() => ({ pass: window.__HL.S.flags.rosen.pass, text: document.getElementById('overlay-card').textContent }));
assert.equal(s.pass, true); assert.ok(/ROSEN HOUSE|ROSEN-HAUS/i.test(s.text));
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(100);

// Open the gate from outside and enter Sector 07.
await H(() => window.__HL.debugTeleport(183, 61, 'right')); await page.waitForTimeout(80);
assert.ok(/REFERRAL/.test(await H(() => document.getElementById('vp-prompt-text').textContent)));
await page.keyboard.press('e'); await page.waitForTimeout(180);
s = await H(() => ({ open: window.__HL.S.flags.rosen.open, solid: !!window.__HL.SOL[61 * 220 + 184] }));
assert.equal(s.open, true); assert.equal(s.solid, false);
await H(() => window.__HL.debugTeleport(186, 61, 'right')); await page.waitForTimeout(160);
assert.ok((await H(() => document.getElementById('stat-sector').textContent)).includes('07'));
assert.ok((await H(() => document.getElementById('stat-sector').textContent)).includes('ROSEN HOUSE'));
assert.ok((await H(() => window.HALF_LIGHT_ART.current)) === 'sector-rosen', 'new Signal Feed scene for Sector 07');

// Eldon gives the house orientation.
await H(() => window.__HL.debugTalk('eldon')); await page.waitForTimeout(120);
assert.ok((await H(() => document.getElementById('overlay-card').textContent)).includes('ELDON ROSEN'));
await page.keyboard.press('Escape'); await page.waitForTimeout(80);

// Rachael's Voigt-Kampff mini-quest.
await H(() => window.__HL.debugTalk('rachael')); await page.waitForTimeout(100);
await page.click('#overlay-card .choices .choice-btn:nth-child(1)'); await page.waitForTimeout(100);
await page.click('#overlay-card .choices .choice-btn:nth-child(1)'); await page.waitForTimeout(140);
s = await H(() => ({ done: window.__HL.S.flags.rosen.rachael, mercy: window.__HL.S.flags.rosen.mercy, credits: window.__HL.S.credits }));
assert.equal(s.done, true); assert.ok(s.mercy >= 1); assert.equal(s.credits, 60);
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(80);

// Luba's opera room mini-quest.
await H(() => window.__HL.debugTalk('luba')); await page.waitForTimeout(100);
await page.click('#overlay-card .choices .choice-btn:nth-child(1)'); await page.waitForTimeout(140);
s = await H(() => ({ done: window.__HL.S.flags.rosen.luba, credits: window.__HL.S.credits }));
assert.equal(s.done, true); assert.equal(s.credits, 80);
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(80);

// Back room stays sealed until Isidore's kipple job.
await H(() => window.__HL.debugTeleport(190, 72, 'right')); await page.waitForTimeout(80);
await page.keyboard.press('e'); await page.waitForTimeout(140);
assert.ok(/Isidore/.test(await H(() => document.getElementById('overlay-card').textContent)));
await page.keyboard.press('Escape'); await page.waitForTimeout(80);
await H(() => window.__HL.debugTalk('isidore')); await page.waitForTimeout(100);
await page.click('#overlay-card .choices .choice-btn:nth-child(1)'); await page.waitForTimeout(140);
s = await H(() => ({ done: window.__HL.S.flags.rosen.isidore, credits: window.__HL.S.credits }));
assert.equal(s.done, true); assert.equal(s.credits, 95);
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(80);
await H(() => window.__HL.debugTeleport(190, 72, 'right')); await page.waitForTimeout(80);
await page.keyboard.press('e'); await page.waitForTimeout(140);
s = await H(() => ({ open: window.__HL.S.flags.rosen.prisOpen, solid: !!window.__HL.SOL[72 * 220 + 191] }));
assert.equal(s.open, true); assert.equal(s.solid, false);

// Pris's hidden room mini-quest.
await H(() => window.__HL.debugTeleport(193, 72, 'right')); await page.waitForTimeout(80);
await H(() => window.__HL.debugTalk('pris')); await page.waitForTimeout(100);
await page.click('#overlay-card .choices .choice-btn:nth-child(1)'); await page.waitForTimeout(140);
s = await H(() => ({ done: window.__HL.S.flags.rosen.pris, credits: window.__HL.S.credits }));
assert.equal(s.done, true); assert.equal(s.credits, 115);
await page.click('#overlay-card .choices .choice-btn.primary'); await page.waitForTimeout(80);

// Map shows the dashed Rosen district, label and opened gate marker.
await page.keyboard.press('m'); await page.waitForTimeout(220);
s = await H(() => ({
  gate: document.querySelector('#overlay-card .mp-rosen-gate')?.getAttribute('class') || '',
  rosen: !!document.querySelector('#overlay-card .mp-dist.mp-rosen'),
  label: [...document.querySelectorAll('#overlay-card .mp-label')].some(x => x.textContent === 'ROSEN'),
}));
assert.ok(s.rosen && s.label && s.gate.includes('on'), JSON.stringify(s));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);

// German mode shows localized district/NPC/dialogue strings for the new area.
await H(() => window.__HL.setLang('de')); await page.waitForTimeout(120);
await page.keyboard.press('m'); await page.waitForTimeout(180);
assert.ok(await H(() => [...document.querySelectorAll('#overlay-card .mp-label')].some(x => x.textContent === 'ROSEN')));
await page.keyboard.press('Escape'); await page.waitForTimeout(80);
await H(() => window.__HL.debugTeleport(186, 61, 'right')); await page.waitForTimeout(100);
assert.ok((await H(() => document.getElementById('stat-sector').textContent)).includes('ROSEN-HAUS'));
await H(() => window.__HL.debugTalk('rachael')); await page.waitForTimeout(100);
assert.ok((await H(() => document.getElementById('overlay-card').textContent)).includes('Die Nadel funktioniert noch'));

assert.deepEqual(errors, []);
console.log('ROSEN_OK');
await browser.close();

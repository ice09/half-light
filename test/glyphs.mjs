// Verifies the world grid uses one fixed 0.6em advance for every glyph, even
// symbols IBM Plex Mono lacks (they come from the embedded HL Symbols subset).
import { launch, url } from './_pw.mjs';
import assert from 'node:assert/strict';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(400);
await page.keyboard.press('Enter');
await page.waitForTimeout(300);

const report = await page.evaluate(async () => {
  const HL = window.__HL;
  await document.fonts.ready;
  const gridStyle = getComputedStyle(document.getElementById('grid'));
  const font = `500 100px ${gridStyle.fontFamily}`;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = font;
  const chars = new Set();
  for (const ch of HL.CH) chars.add(ch);
  for (const ch of '◈☼◎○▣✦▲@!░·äöüÄÖÜß„“–—…') chars.add(ch);
  const widths = [];
  for (const ch of chars) {
    if (ch === ' ' || ch === undefined) continue;
    widths.push({ ch, w: ctx.measureText(ch).width });
  }
  widths.sort((a, b) => Math.abs(b.w - 60) - Math.abs(a.w - 60));
  const fonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family} ${f.weight}`);
  const rowSpans = document.querySelectorAll('#grid > .grid-row');
  const rowHeights = [...rowSpans].map(r => r.getBoundingClientRect().height);
  const gridRect = document.getElementById('grid').getBoundingClientRect();
  const view = HL.view;
  // check one whole-row's rendered width = cols * 0.6em by summing char widths
  return { unique: chars.size, worst: widths.slice(0, 10).map(x => [x.ch, +x.w.toFixed(3)]), sample: widths.slice(-3).map(x => [x.ch, +x.w.toFixed(3)]), fonts, gridW: gridRect.width, expectedW: view.cols * view.charW, gridH: gridRect.height, expectedH: view.rows * view.linePx, rowHeights: [Math.min(...rowHeights), Math.max(...rowHeights)], fs: view.fs, cols: view.cols };
});
console.log(JSON.stringify(report, null, 1));
for (const [ch, w] of report.worst) assert.ok(Math.abs(w - 60) < 0.05, `glyph ${ch} has advance ${w}px (expected 60px at 100px)`);
assert.ok(Math.abs(report.gridW - report.expectedW) < 1.5, 'grid width matches cols × cell width');
assert.ok(Math.abs(report.gridH - report.expectedH) < 0.5, 'grid height matches rows × line height');
assert.ok(Math.abs(report.rowHeights[0] - report.rowHeights[1]) < 0.05, 'row heights are fixed and identical');
assert.ok(report.fonts.some(f => f.includes('HL Symbols')), 'HL Symbols loaded');
assert.deepEqual(errors, []);
console.log('GLYPHS_OK');
await browser.close();

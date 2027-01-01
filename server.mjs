#!/usr/bin/env node
// HALF//LIGHT self-modification daemon — Node ESM, built-in modules only.
import http from 'node:http';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = path.resolve(process.env.EVOLVE_ROOT || path.dirname(fileURLToPath(import.meta.url)));
const BASE_INDEX = path.join(ROOT, 'index.html');
const LINEAGE_PATH = path.join(ROOT, 'lineage.json');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = (() => {
  const n = Number(process.env.PORT);
  return Number.isInteger(n) && n >= 0 && n <= 65535 ? n : 8787;
})();
const OPENCODE_BIN = process.env.OPENCODE_BIN || 'opencode';
const MODEL = process.env.EVOLVE_MODEL || 'opencode-go/deepseek-v4.1-flash';
const MOCK = process.env.EVOLVE_MOCK === '1';
const DEFAULT_VERSION = (() => {
  const raw = process.env.EVOLVE_DEFAULT_VERSION;
  if (raw === undefined || raw === '') return 5;
  if (raw === '0') return 0;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 5;
})();
const MAX_VERSIONS = (() => {
  const raw = process.env.EVOLVE_MAX_VERSIONS;
  if (raw === undefined || raw === '') return 999;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 999;
})();
const TIMEOUT_MS = (() => {
  const n = Number(process.env.EVOLVE_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 900000;
})();

const MAX_BODY_BYTES = 64 * 1024;
const MAX_STDOUT_BYTES = 4 * 1024 * 1024;
const MAX_PROMPT_BYTES = 35000;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

const FORBIDDEN_JS_RE = /\b(?:fetch|eval|setInterval|requestAnimationFrame)\s*\(|XMLHttpRequest|WebSocket|EventSource|new\s+Function|localStorage|sessionStorage|document\s*\.\s*cookie|window\s*\.\s*open|location\s*\.\s*(?:href|assign|replace)|document\s*\.\s*write/i;

class AppError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

let state = null;
let busy = false;
let activeChild = null;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function latestVersion() {
  return state.history.length ? state.history[state.history.length - 1].version : 0;
}

function publicLineage(history) {
  return history.map((h) => ({
    version: h.version,
    name: h.name,
    summary_en: h.summary_en,
    summary_de: h.summary_de,
    trigger: h.trigger,
    createdAt: h.createdAt,
  }));
}

function clipBytes(str, maxBytes) {
  const s = String(str ?? '');
  if (maxBytes <= 0) return '';
  if (Buffer.byteLength(s, 'utf8') <= maxBytes) return s;
  return Buffer.from(s, 'utf8').subarray(0, maxBytes).toString('utf8').replace(/\uFFFD+$/g, '');
}

function clipText(str, maxChars) {
  return str.length > maxChars ? str.slice(0, maxChars).trimEnd() : str;
}

function sanitizeComment(str) {
  return String(str ?? '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/\*\//g, '* /')
    .replace(/[<>]/g, '')
    .trim();
}

// ---------------------------------------------------------------------------
// Mock mutations (EVOLVE_MOCK=1) — deterministic rotation, valid by contract.
// ---------------------------------------------------------------------------

const MOCK_VARIANTS = [
  {
    id: 'acid',
    name: 'ACID DAWN',
    summary_en: "Vesper-9's amber dusk curdles into acid-lime daylight, and the grid tastes of battery and green static.",
    summary_de: 'Vesper-9s bernsteinfarbene Dämmerung gerinnt zu giftigem Limettentag; das Raster schmeckt nach Batterie und grünem Rauschen.',
    ticker_en: 'VESPER-9 // ACID DAWN // LIME STATIC 41% // GREEN DRIZZLE',
    ticker_de: 'VESPER-9 // SÄUREMORGEN // LIMETTENRAUSCHEN 41% // GRÜNER NIESEL',
    log_en: 'ACID DAWN floods the grid — amber dusk turns lime and the static starts to fizz.',
    log_de: 'SÄUREMORGEN flutet das Raster — Bernsteindämmerung wird limettengrün und das Rauschen beginnt zu zischen.',
    toast_en: 'ACID DAWN // green static rising',
    toast_de: 'SÄUREMORGEN // grünes Rauschen steigt',
    css: `:root{--bg:#050a05;--bg2:#0a1207;--panel:#0d160b;--panel2:#13200f;--line:#2a3b1d;--line2:#44602c;--ink:#eef5d8;--ink-dim:#b3c29a;--ink-mute:#7d8d67;--amber:#c8ff5a;--hot:#f6ffe0;--pink:#ff6b9d;--pink-hot:#ff4d8d;--cyan:#7df5d2;--cyan-hot:#b7ffe9;--blue:#9dd0ff;--violet:#c9b8ff;--yellow:#e8ff66;--mint:#9dffb0;--red:#ff6f5e;--orange:#ffb45e;}
body{background-color:#050a05;background-image:radial-gradient(1100px 650px at 86% -10%,rgba(200,255,90,.14),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(125,245,210,.08),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(180deg,rgba(0,18,0,.2) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(200,255,90,.04) 0 2px,transparent 2px 9px);opacity:.68;mix-blend-mode:multiply;}
.crt-scan::after{background:linear-gradient(180deg,transparent,rgba(200,255,90,.09),transparent);animation-duration:8s;}
.brand-word{color:#f2ffd9;text-shadow:0 0 20px rgba(200,255,90,.45);}
.brand-slash,.brand-mark{color:var(--amber);text-shadow:0 0 14px rgba(200,255,90,.6);}
.brand-ver{color:var(--ink-mute);}
.clock{color:var(--amber);text-shadow:0 0 14px rgba(200,255,90,.5);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 55%,rgba(2,12,0,.58) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.42;mix-blend-mode:screen;}
.evo-atmos--acid{opacity:.42;background:linear-gradient(105deg,transparent 0 18%,rgba(200,255,90,.16) 18.2%,transparent 18.6% 52%,rgba(125,245,210,.12) 52.2%,transparent 52.7% 100%),radial-gradient(60% 40% at 80% 100%,rgba(200,255,90,.16),transparent 70%);animation:evo-acid-drift 16s ease-in-out infinite alternate;}
@keyframes evo-acid-drift{from{transform:translate3d(-1.5%,0,0);}to{transform:translate3d(1.5%,-1%,0);}}`,
  },
  {
    id: 'mono',
    name: 'MONO STATIC',
    summary_en: 'Color drains from Vesper-9; the city renders itself in bone-white static and hard black glass.',
    summary_de: 'Die Farbe weicht aus Vesper-9; die Stadt zeichnet sich in knochenweißem Rauschen und hartem schwarzem Glas.',
    ticker_en: 'VESPER-9 // MONO STATIC // CHROMA 00% // SIGNAL BONE-WHITE',
    ticker_de: 'VESPER-9 // MONORAUSCHEN // FARBE 00% // SIGNAL KNOCHENWEISS',
    log_en: 'MONO STATIC settles in — chrome drains from Vesper-9 and every sign turns bone-white.',
    log_de: 'MONORAUSCHEN legt sich über die Stadt — das Chrom weicht aus Vesper-9 und jedes Schild wird knochenweiß.',
    toast_en: 'MONO STATIC // chroma 00%',
    toast_de: 'MONORAUSCHEN // Farbe 00%',
    css: `:root{--bg:#060607;--bg2:#0c0c0e;--panel:#101013;--panel2:#17171b;--line:#33333a;--line2:#57575f;--ink:#f3f0e8;--ink-dim:#bcb9b2;--ink-mute:#807e7a;--amber:#f5f2e9;--hot:#ffffff;--pink:#c9c7cf;--pink-hot:#f4f0ea;--cyan:#dbe1e8;--cyan-hot:#f5f8fb;--blue:#b2b9c4;--violet:#c8c5d0;--yellow:#e9e6dc;--mint:#dfe6df;--red:#d9d2d2;--orange:#c9c2bb;}
body{background-color:#060607;background-image:radial-gradient(1100px 650px at 88% -12%,rgba(235,230,220,.10),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(190,190,200,.07),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(180deg,rgba(0,0,0,.26) 0 1px,transparent 1px 2px);opacity:.8;mix-blend-mode:multiply;}
.crt-scan::after{background:linear-gradient(180deg,transparent,rgba(255,255,255,.07),transparent);animation-duration:18s;}
.brand-word{color:#faf7ef;text-shadow:0 0 18px rgba(255,255,255,.28);}
.brand-slash,.brand-mark{color:#e8e4da;text-shadow:0 0 12px rgba(255,255,255,.35);}
.brand-ver{color:#9a978f;}
.clock{color:#f1ede2;text-shadow:0 0 14px rgba(255,255,255,.3);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 46%,rgba(0,0,0,.7) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.34;mix-blend-mode:screen;}
.evo-atmos--mono{opacity:.34;background:repeating-linear-gradient(90deg,transparent 0 12.4%,rgba(255,255,255,.11) 12.5%,transparent 12.6% 25%),linear-gradient(180deg,rgba(255,255,255,.05),transparent 22% 78%,rgba(255,255,255,.05));animation:evo-mono-flicker 9s steps(1,end) infinite;}
@keyframes evo-mono-flicker{0%,100%{opacity:.32;}46%{opacity:.34;}48%{opacity:.2;}50%{opacity:.36;}92%{opacity:.3;}}`,
  },
  {
    id: 'blush',
    name: 'BLUSH PROTOCOL',
    summary_en: 'Vesper-9 blushes hot magenta; vertical scanlines slice the night like neon rain.',
    summary_de: 'Vesper-9 errötet in heißem Magenta; vertikale Scanlinien schneiden die Nacht wie Neonregen.',
    ticker_en: 'VESPER-9 // BLUSH PROTOCOL // PINK STATIC 88% // VERTICAL SCAN',
    ticker_de: 'VESPER-9 // PINKPROTOKOLL // ROSA STATIK 88% // VERTIKALSCAN',
    log_en: 'BLUSH PROTOCOL ignites — magenta light spills across the grid and the scanlines turn vertical.',
    log_de: 'PINKPROTOKOLL zündet — magenta Licht flutet das Raster und die Scanlinien stehen jetzt senkrecht.',
    toast_en: 'BLUSH PROTOCOL // vertical scan engaged',
    toast_de: 'PINKPROTOKOLL // Vertikalscan aktiv',
    css: `:root{--bg:#0b050c;--bg2:#140813;--panel:#180b17;--panel2:#241021;--line:#462238;--line2:#6f365a;--ink:#ffe9f2;--ink-dim:#d3aebf;--ink-mute:#987587;--amber:#ffb3d1;--hot:#fff2f8;--pink:#ff3d8d;--pink-hot:#ff7ab8;--cyan:#9df3ff;--cyan-hot:#d4fbff;--blue:#b48cff;--violet:#d3a2ff;--yellow:#ffe08a;--mint:#9dffd8;--red:#ff5f7e;--orange:#ffa07a;}
body{background-color:#0b050c;background-image:radial-gradient(1100px 650px at 88% -12%,rgba(255,61,141,.18),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(211,162,255,.11),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(90deg,rgba(255,61,141,.15) 0 1px,transparent 1px 4px);opacity:.5;mix-blend-mode:screen;}
.crt-scan::after{height:28vh;background:linear-gradient(180deg,transparent,rgba(255,61,141,.11),transparent);animation-duration:7s;}
.brand-word{color:#ffe1ee;text-shadow:0 0 22px rgba(255,61,141,.6);}
.brand-slash,.brand-mark{color:var(--pink-hot);text-shadow:0 0 15px rgba(255,61,141,.7);}
.brand-ver{color:#c18ea5;}
.clock{color:var(--pink-hot);text-shadow:0 0 15px rgba(255,61,141,.65);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 54%,rgba(30,2,18,.62) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.5;mix-blend-mode:screen;}
.evo-atmos--blush{opacity:.5;background:linear-gradient(90deg,transparent 0 12%,rgba(255,61,141,.14) 12.2%,transparent 12.8% 62%,rgba(211,162,255,.12) 62.2%,transparent 62.8% 100%),radial-gradient(70% 50% at 50% 110%,rgba(255,61,141,.16),transparent 70%);animation:evo-blush-breathe 11s ease-in-out infinite alternate;}
@keyframes evo-blush-breathe{from{transform:translate3d(0,1%,0) scale(1.01);}to{transform:translate3d(0,-1%,0) scale(1.03);}}`,
  },
  {
    id: 'rain',
    name: 'GLASS RAIN',
    summary_en: 'Warm mint rain rinses Vesper-9; every streetlight drips cyan and the grid smells of ozone.',
    summary_de: 'Warmer Minzregen spült Vesper-9 sauber; jede Straßenlaterne tropft cyan und das Raster riecht nach Ozon.',
    ticker_en: 'VESPER-9 // GLASS RAIN // MINT FRONT 72% // OZONE DRIZZLE',
    ticker_de: 'VESPER-9 // GLASREGEN // MINZFRONT 72% // OZONNIESEL',
    log_en: 'GLASS RAIN moves in — mint water beads on the grid and every relay smells of ozone.',
    log_de: 'GLASREGEN zieht auf — Minzwasser perlt auf dem Raster und jedes Relais riecht nach Ozon.',
    toast_en: 'GLASS RAIN // mint front arriving',
    toast_de: 'GLASREGEN // Minzfront zieht auf',
    css: `:root{--bg:#040b0d;--bg2:#071519;--panel:#0a191e;--panel2:#0f252b;--line:#1e3d44;--line2:#31616b;--ink:#e9fff8;--ink-dim:#a9d0c9;--ink-mute:#6f9993;--amber:#8ff7d0;--hot:#f0fffb;--pink:#ff86b5;--pink-hot:#ff6aa5;--cyan:#63e6f0;--cyan-hot:#b7fbff;--blue:#7bb8ff;--violet:#a8c7ff;--yellow:#dcff9e;--mint:#7ef0b8;--red:#ff7a6e;--orange:#ffc07a;}
body{background-color:#040b0d;background-image:radial-gradient(1100px 650px at 88% -12%,rgba(126,240,184,.14),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(99,230,240,.11),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(180deg,rgba(0,22,26,.22) 0 1px,transparent 1px 4px);opacity:.56;mix-blend-mode:multiply;}
.crt-scan::after{background:linear-gradient(180deg,transparent,rgba(126,240,184,.09),transparent);animation-duration:16s;}
.brand-word{color:#eefff9;text-shadow:0 0 18px rgba(126,240,184,.42);}
.brand-slash,.brand-mark{color:var(--mint);text-shadow:0 0 14px rgba(126,240,184,.55);}
.brand-ver{color:#84b3aa;}
.clock{color:var(--mint);text-shadow:0 0 14px rgba(126,240,184,.5);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 54%,rgba(0,16,20,.6) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.42;mix-blend-mode:screen;}
.evo-atmos--rain{opacity:.42;background:repeating-linear-gradient(112deg,transparent 0 28px,rgba(126,240,184,.13) 28px 29px,transparent 29px 61px,rgba(99,230,240,.10) 61px 62px);background-size:220px 220px;animation:evo-rain-fall 14s linear infinite;}
@keyframes evo-rain-fall{from{background-position:0 0;}to{background-position:-82px 220px;}}`,
  },
  {
    id: 'violet',
    name: 'VIOLET HOUR',
    summary_en: 'Vesper-9 slips into ultraviolet dusk; street glyphs hum purple and every shadow gains a violet edge.',
    summary_de: 'Vesper-9 gleitet in ultraviolette Dämmerung; Straßenglyphen summen violett und jeder Schatten bekommt einen veilchenfarbenen Rand.',
    ticker_en: 'VESPER-9 // VIOLET HOUR // UV INDEX 91% // PURPLE FRONT',
    ticker_de: 'VESPER-9 // VEILCHENSTUNDE // UV-INDEX 91% // LILAFRONT',
    log_en: 'VIOLET HOUR begins — ultraviolet dusk pools in the alleys and the shadows turn purple.',
    log_de: 'VEILCHENSTUNDE beginnt — ultraviolettes Zwielicht sammelt sich in den Gassen und die Schatten werden violett.',
    toast_en: 'VIOLET HOUR // UV index 91%',
    toast_de: 'VEILCHENSTUNDE // UV-Index 91%',
    css: `:root{--bg:#080612;--bg2:#100b20;--panel:#130e25;--panel2:#1b1433;--line:#342a57;--line2:#554685;--ink:#f3ebff;--ink-dim:#bbb0dc;--ink-mute:#867da8;--amber:#e8c7ff;--hot:#fbf3ff;--pink:#ff6fc7;--pink-hot:#ff4fb8;--cyan:#9ad8ff;--cyan-hot:#d4efff;--blue:#8c9bff;--violet:#c39bff;--yellow:#f3d9ff;--mint:#a8ffe6;--red:#ff6f91;--orange:#ffb38a;}
body{background-color:#080612;background-image:radial-gradient(1100px 650px at 88% -12%,rgba(195,155,255,.17),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(255,111,199,.10),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(180deg,rgba(12,4,28,.22) 0 1px,transparent 1px 3px);opacity:.6;mix-blend-mode:multiply;}
.crt-scan::after{background:linear-gradient(180deg,transparent,rgba(195,155,255,.1),transparent);animation-duration:12s;}
.brand-word{color:#f5eaff;text-shadow:0 0 20px rgba(195,155,255,.58);}
.brand-slash{color:var(--pink);text-shadow:0 0 14px rgba(255,111,199,.55);}
.brand-mark{color:var(--violet);text-shadow:0 0 14px rgba(195,155,255,.65);}
.brand-ver{color:#8d82b3;}
.clock{color:var(--violet);text-shadow:0 0 15px rgba(195,155,255,.55);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 52%,rgba(18,6,40,.66) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.46;mix-blend-mode:screen;}
.evo-atmos--violet{opacity:.46;background:linear-gradient(125deg,transparent 0 22%,rgba(195,155,255,.14) 22.2%,transparent 22.8% 58%,rgba(255,111,199,.10) 58.2%,transparent 58.8% 100%),radial-gradient(55% 45% at 18% 0%,rgba(195,155,255,.16),transparent 72%);animation:evo-violet-sway 17s ease-in-out infinite alternate;}
@keyframes evo-violet-sway{from{transform:translate3d(-1%,-0.5%,0);}to{transform:translate3d(1.2%,1%,0);}}`,
  },
  {
    id: 'ember',
    name: 'SOLAR FLARE',
    summary_en: 'A red-gold flare storms the grid; Vesper-9 flickers like an overheated sign and the static runs hot.',
    summary_de: 'Ein rot-goldener Flare stürmt das Raster; Vesper-9 flackert wie ein überhitztes Schild und das Rauschen läuft heiß.',
    ticker_en: 'VESPER-9 // SOLAR FLARE // HEAT 97% // EMBER STATIC',
    ticker_de: 'VESPER-9 // SONNENFLARE // HITZE 97% // GLUTRAUSCHEN',
    log_en: 'SOLAR FLARE hits the grid — ember light storms the towers and the static runs hot.',
    log_de: 'SONNENFLARE trifft das Raster — Glutlicht stürmt die Türme und das Rauschen läuft heiß.',
    toast_en: 'SOLAR FLARE // heat 97%',
    toast_de: 'SONNENFLARE // Hitze 97%',
    css: `:root{--bg:#0d0604;--bg2:#180b06;--panel:#1b0e09;--panel2:#27150e;--line:#4b2a1d;--line2:#774431;--ink:#fff0df;--ink-dim:#d3b4a1;--ink-mute:#9a7b69;--amber:#ffb347;--hot:#fff5e4;--pink:#ff6257;--pink-hot:#ff8a5c;--cyan:#ffc46b;--cyan-hot:#ffe4a8;--blue:#ff9d7a;--violet:#ffb38a;--yellow:#ffe066;--mint:#ffe2a1;--red:#ff5d4d;--orange:#ff9b62;}
body{background-color:#0d0604;background-image:radial-gradient(1100px 650px at 88% -12%,rgba(255,98,87,.17),transparent 62%),radial-gradient(950px 650px at -8% 112%,rgba(255,179,71,.12),transparent 62%);}
.crt-scan{background:repeating-linear-gradient(180deg,rgba(24,4,0,.25) 0 2px,transparent 2px 3px);opacity:.66;mix-blend-mode:multiply;}
.crt-scan::after{background:linear-gradient(180deg,transparent,rgba(255,179,71,.1),transparent);animation-duration:5s;}
.brand-word{color:#fff0da;text-shadow:0 0 22px rgba(255,98,87,.55);}
.brand-slash,.brand-mark{color:var(--pink);text-shadow:0 0 15px rgba(255,98,87,.65);}
.brand-ver{color:#b18a74;}
.clock{color:var(--amber);text-shadow:0 0 15px rgba(255,179,71,.55);}
.crt-vignette{background:radial-gradient(ellipse at center,transparent 52%,rgba(28,6,0,.64) 100%);}
.evo-atmos{position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;opacity:.44;mix-blend-mode:screen;}
.evo-atmos--ember{opacity:.44;background:linear-gradient(180deg,rgba(255,98,87,.14),transparent 22% 78%,rgba(255,179,71,.16)),repeating-linear-gradient(78deg,transparent 0 34px,rgba(255,179,71,.10) 34px 35px,transparent 35px 72px);animation:evo-ember-rise 13s ease-in-out infinite alternate;}
@keyframes evo-ember-rise{from{transform:translate3d(0,1%,0);}to{transform:translate3d(0,-1.2%,0);}}`,
  },
];

function mockJs(v) {
  const q = JSON.stringify;
  return `(function(){
  var E = window.HALF_LIGHT_EVO;
  if (!E) return;
  var T_EN = ${q(v.ticker_en)}, T_DE = ${q(v.ticker_de)};
  var L_EN = ${q(v.log_en)}, L_DE = ${q(v.log_de)};
  var O_EN = ${q(v.toast_en)}, O_DE = ${q(v.toast_de)};
  function pick(en, de) { return typeof E.pick === 'function' ? E.pick(en, de) : en; }
  var token = {};
  window.__HL_MOCK_LATEST = token;
  function paint() {
    if (window.__HL_MOCK_LATEST !== token) return;
    var tk = document.getElementById('ticker');
    if (tk) tk.textContent = pick(T_EN, T_DE);
  }
  paint();
  var atmo = document.getElementById('evo-mock-atmos');
  if (!atmo) {
    atmo = document.createElement('div');
    atmo.id = 'evo-mock-atmos';
    atmo.setAttribute('aria-hidden', 'true');
    document.body.appendChild(atmo);
  }
  atmo.className = 'evo-atmos evo-atmos--' + ${q(v.id)};
  function announce() {
    var line = pick(L_EN, L_DE);
    if (typeof E.log === 'function') E.log('<span class="amber">[EVO]</span> ' + line, 'EVO', '');
    if (typeof E.toast === 'function') E.toast(pick(O_EN, O_DE), '', 2800);
  }
  announce();
  if (typeof E.on === 'function') {
    E.on('langchange', paint);
    E.on('start', function () { if (window.__HL_MOCK_LATEST === token) announce(); });
  }
})();`;
}

function mockRawMutation(version) {
  const v = MOCK_VARIANTS[(Math.max(1, version) - 1) % MOCK_VARIANTS.length];
  return {
    name: v.name,
    summary_en: v.summary_en,
    summary_de: v.summary_de,
    ticker_en: v.ticker_en,
    ticker_de: v.ticker_de,
    css: v.css,
    js: mockJs(v),
  };
}

// ---------------------------------------------------------------------------
// Model prompt.
// ---------------------------------------------------------------------------

const MUTATION_BRIEF = `You are the mutation daemon inside HALF//LIGHT, a single-file ASCII/text cyberpunk open-world browser game set in Vesper-9. The game is a self-modifying loop: every accepted mutation appends a new layer (CSS + JS + identity) to the city, stands up a new cumulative version, and redirects the player to _vN, which auto-resumes from saved state. Write the next layer as if the city were evolving its story around the player.

PRIMARY DIRECTION — STORY, QUESTS, PEOPLE
The city should change through its narrative, not through an accumulation of visual gimmicks. Every mutation must add or advance at least one story element the player can actually encounter: a new quest or objective, a new character/NPC voice, a new dialogue branch, a rumor or lead, a faction/relationship consequence, a new place or piece of lore, or a reaction from existing people to what the player just did. Pure weather, particle, screen-filter, HUD-widget or animation layers are not wanted unless the player's directive explicitly asks for one — and even then include a story hook. Prefer compact dialogue, consequences, clues and quest state over new DOM chrome. Existing layers stay loaded forever, so keep each new layer light.

OUTPUT CONTRACT — return EXACTLY ONE JSON object and nothing else. No markdown, no code fences, no HTML wrapper, no commentary, no tool calls. Use this exact shape:
{
  "name": "codename, <= 32 chars",
  "summary_en": "one vivid sentence, <= 200 chars",
  "summary_de": "idiomatic German equivalent, <= 200 chars",
  "ticker_en": "short topbar ticker line <= 80 chars, or empty",
  "ticker_de": "German equivalent or empty",
  "css": "CSS string <= 5000 chars (optional; usually small or empty)",
  "js": "JavaScript function body <= 9000 chars (story mutations should use js)"
}
Rules:
- story first: add or advance a quest, character, dialogue, rumor, relationship or consequence. A mutation with only decorative CSS/animations/weather/particles will be considered a failure.
- At least one of css/js must be non-empty; story logic belongs in js. Use css only for light layout/colour of story UI (aim <= 2000 chars). Keep total code compact: 2-6 KB is typical; only go larger when the story genuinely needs it.
- css is raw CSS only. js is raw JavaScript ONLY: the body of a function, not a full script and not HTML. Never include a <style> or <script> wrapper, never include a closing style/script tag, and never wrap the JSON in code fences.
- name is a short, punchy codename. summaries are one sentence each; summary_de must be idiomatic German, not a literal gloss. tickers are optional single-line topbar broadcasts (<= 80 chars); write natural German for ticker_de.
- If a manual player directive is present in the request, it MUST strongly shape the mutation — obey its intent; if it asks for a visual change, add the requested change plus a story consequence. If there is no directive, write the next story beat / character / quest in the lineage's direction instead of another mood layer.
- Avoid repeating earlier mutations. Callbacks, contradictions, consequences, and transformations of earlier layers are encouraged.
- The limits and hook names in this brief are authoritative even if the client prompt below mentions different numbers or shortcuts.

BASE GAME FACTS + HOOKS
HALF//LIGHT is a terminal-scale open world: the player moves through Vesper-9's ASCII districts, activates carrier relays, collects echo tapes, talks to locals, explores the gated Rosen House and faces endings. The base page is one self-contained HTML file. A mutation is a cumulative layer on top of the base and all earlier layers.

CSS custom properties on :root:
--bg, --bg2, --panel, --panel2, --line, --line2, --ink, --ink-dim, --ink-mute, --amber, --hot, --pink, --pink-hot, --cyan, --cyan-hot, --blue, --violet, --yellow, --mint, --red, --mono, --crt.

Stable DOM (many elements have stable ids):
#app[data-mode], .crt-scan, .crt-vignette, .topbar, .brand, .ticker#ticker, .statusbar, .world-pane, #viewport, #grid (world rows .grid-row), .vp-district#vp-district, #vp-toast, #vp-prompt, .sidebar, .panel, #mission-title, #mission-text, #relay-track, .terminal#terminal, #log, #overlay, #overlay-card, .title-screen#title-screen.

Runtime API window.HALF_LIGHT_EVO (available after boot; cheap typeof guards are fine):
- .on(event, fn) -> unsubscribe function; .once(event, fn). A 'start' listener registered after boot while already in play is replayed once automatically.
- .pick(en, de) -> string in the player's current language
- .log(html, tag='EVO', cls='') -> write a line to the terminal log
- .toast(html, kind='', ms=2500) -> show a viewport toast
- .version, .manifest, .lang
- .state -> live save state: credits (number), elapsed (seconds), player {x, y, dir}, relays (OBJECT of five booleans, not a number), echoes (OBJECT map, not a number), flags (OBJECT; custom story flags may be stored here as plain JSON values), flags.side (number), flags.rosen (object), stats, nodes, shell
- .api -> { get state(), get lang(), get version(), get district() -> current district id string or null ('capsule','bazaar','helix','gardens','underline','docks','static','rosen'), get relays() -> number 0-5, get echoes() -> number 0-10, get root(), get viewport(), get grid(), get logEl(), addStyle(id, css), removeStyle(id), addOverlay(id, html), removeOverlay(id) }

Events emitted by the base game: ready ({version, lang}); start ({resume, version}); district ({id, name}); relay ({id, count}); echo ({id, count}); blink ({x, y, d, dist}); warp ({id, x, y}); scan ({found, nearest}); dialogue ({name}); interact ({type, id}); side ({}); ending ({kind}); overlay ({type, open}); langchange ({lang}); milestone ({trigger}); evolutionStart ({trigger, auto, directive}); evolutionError ({trigger, error}); evolutionUnavailable ({}).

NARRATIVE AUTHORING CONTRACT — follow strictly:
1. ACTIVATION: mutation scripts run only AFTER the base game boots and after its init(). On /_vN/?evo=1 the save resumes before your script exists, so 'start' has already fired; E.on('start', ...) is replayed for late listeners, but ALSO initialize immediately from E.api.district / E.api.state.player if your story hook depends on where the player is. Never read state.district (it does not exist) and never coerce E.state.relays/echoes with Number() (they are objects — use E.api.relays and E.api.echoes for counts).
2. REACHABLE STORY: put the beat where the player already is — react to dialogue/interact/relay/echo/district/side/ending events, append a lead/rumor to the terminal log, extend an existing character's next conversation, or offer a compact dismissible journal/dialogue overlay using existing CSS tokens. Do not add always-visible viewport HUD panels, fullscreen overlays, particle/rain layers or new control schemes. If you show a modal, include a clear close button, Escape handling, and never block the game permanently.
3. LIGHTWEIGHT DOM + CLEANUP: reuse existing log/toast/modal styles; create fewer than ~40 DOM nodes per layer; remove transient overlays/listeners cleanly; no new fonts or images. If you must position a small tooltip/panel inside #viewport, respect the reserved right-side .art-dock (min-width:1000px): use right: calc(var(--art-dock, 0px) + 9px) or place it on the left/centre; never cover .art-dock or .vp-controls. Prefer not adding layers there at all.
4. PERSISTENCE + LANGUAGE: store custom quest/story progress on E.state.flags.<uniqueName> as plain JSON values (flags are saved in localStorage by the base save; never touch localStorage yourself). Read missing fields defensively so old saves work. Every visible word must use E.pick(en, de) and re-render on 'langchange'. New characters need a consistent name/role/voice in English and German.
5. CHECK BEFORE ANSWERING: JS compiles, no page errors, no forbidden API, no setInterval/requestAnimationFrame, no continuous CSS animations/keyframes, no external URLs, visible/readable EN and DE copy, works at 1440x900 and 1280x720, and the story content is reachable within the first few actions after loading (not only via a rare trigger). Keep counts/stat text truthful: use E.api.relays (0–5), E.api.echoes (0–10), state.credits, state.elapsed (seconds).

HOW YOUR JS RUNS
Your js is inserted as the body of a function that runs once after boot, inside a try/catch IIFE. Top-level return is allowed if you need to bail out early. Subscribe with HALF_LIGHT_EVO.on(...); return values/cleanup are not needed. Any visible words you add must use pick(en, de) (or re-render on langchange), because the player can switch EN/DE live. Keep JS deterministic-ish, cheap, and defensive.

TRIGGER MEANINGS (automatic triggers)
- auto_relay: the player just switched on a carrier relay — introduce or advance a person, faction, rumor or quest consequence tied to that relay and its district; avoid visual relay/rain effects.
- auto_echo: the player recovered an echo tape — let that memory reveal a new clue, character, dialogue hook or follow-up quest; story over static effects.
- auto_side: the player completed the noodle delivery — follow up with a new small quest, character beat or consequence involving Mama Volt, K-0 or the docks.
- auto_dialogue: the player just had a conversation — extend that person/place with a new storyline lead, follow-up question, relationship shift or new character to find.
- auto_district: the player entered a district — give that place a new story hook, local character, rumor or quest lead rooted in the district.
- auto_ending: the player reached an ending — add a post-ending epilogue beat, character reaction or new story thread while keeping the city explorable.
- manual: the player pressed EVOLVE and asked the city to change itself; follow the directive, and default to story/quest/character evolution when the directive is broad or empty.

HARD CONSTRAINTS
- Keep the game playable and all existing UI readable. Never remove core UI, permanently cover the whole screen, darken text to unreadable, or break scrolling.
- No external resources, URLs, fonts, images, network calls, or remote assets. No storage (cookies/localStorage/sessionStorage), no navigation/reload. No setInterval, no requestAnimationFrame, no timers faster than ~100ms; one-shot setTimeout only when essential. Avoid CSS @keyframes/animation loops; tiny transitions are fine.
- Forbidden in js: fetch(, XMLHttpRequest, WebSocket, EventSource, eval(, new Function, localStorage, sessionStorage, document.cookie, window.open, location.href, location.assign, location.replace, document.write, setInterval(, requestAnimationFrame(. Any of these rejects the mutation.
- css must not contain a closing style tag (</style, case-insensitive); js must not contain a closing script tag (</script, case-insensitive) — both are rejected as HTML injection.
- Your js must parse as a JavaScript function body (new Function(js) is used as a compile check).
- Keep CSS and JS self-contained; your layer is cumulative and stays active in later versions.`

const TRIGGER_MEANING = {
  first_relay: 'the first relay just came online — introduce a story consequence, person or quest hook tied to this first spark of returning power.',
  all_relays: 'all five carrier relays are live — advance the city-wide story with a new quest line, faction consequence or character reaction.',
  side_done: "the player delivered Mama's noodles to K-0 — reward the kindness with a new small quest, character beat or story consequence involving them.",
  all_tapes: 'all ten echo tapes are recovered — let the archive reveal a new clue, character or epilogue thread rather than a visual overlay.',
  ending_open: "post-ending ('open') — add an epilogue story beat, character reaction or new thread while keeping the city explorable.",
  ending_deal: "post-ending ('deal') — add an epilogue story beat, character reaction or new thread while keeping the city explorable.",
  ending_true: "post-ending ('true') — add an epilogue story beat, character reaction or new thread while keeping the city explorable.",
  manual: 'the player pressed EVOLVE and asked the city to change itself; honor the directive, defaulting to story/quest/character evolution when it is broad or empty.',
  auto_relay: 'a random auto-evolution pulse answered the player switching on a carrier relay — add or advance a person, faction, rumor or quest consequence tied to that relay/district; avoid weather/visual relay effects.',
  auto_echo: 'a random auto-evolution pulse answered the player recovering an echo tape — let the memory reveal a clue, character, dialogue hook or follow-up quest; story over static effects.',
  auto_side: "a random auto-evolution pulse answered the player completing the noodle side job — follow up with a new small quest, character beat or consequence for Mama Volt, K-0 or the docks.",
  auto_dialogue: 'a random auto-evolution pulse answered a conversation — extend that person/place with a new story lead, follow-up question, relationship shift or new character to find.',
  auto_district: 'a random auto-evolution pulse answered the player entering a district — give that district a new story hook, local character, rumor or quest lead rooted there.',
  auto_ending: 'a random auto-evolution pulse answered the player reaching an ending — add a post-ending epilogue beat, character reaction or new story thread while keeping the city explorable.',
};

function buildPrompt({ version, latest, trigger, lang, prompt, directive, contextJson, history, lastMutation }) {
  const meaning = TRIGGER_MEANING[trigger.toLowerCase()] || `automatic trigger "${trigger}" — interpret it boldly as a new turn for Vesper-9.`;
  const recent = history.slice(-10);
  let lineageText = '(none — this is the first mutation; the base city is the current version)';
  if (recent.length) {
    lineageText = recent.map((h) => {
      const en = clipText(h.summary_en || '', 130);
      const de = clipText(h.summary_de || '', 130);
      return `- _v${h.version} ${JSON.stringify(h.name || '')} [${h.trigger || 'unknown'}]: ${en} | DE: ${de}`;
    }).join('\n');
    lineageText = clipBytes(lineageText, 2200);
  }
  let lastCode = '(none)';
  if (lastMutation) {
    const cssPart = clipBytes(lastMutation.css || '(empty)', 500);
    const jsPart = clipBytes(lastMutation.js || '(empty)', 700);
    lastCode = `CSS: ${cssPart}\nJS: ${jsPart}`;
  }
  const directiveText = directive ? directive : '(none)';
  const head = `${MUTATION_BRIEF}

REQUEST
- Current live version: ${latest === 0 ? 'none yet (base index.html)' : `_v${latest} (version ${latest})`}
- Mutation target: _v${version} (version ${version})
- Trigger: ${trigger} — ${meaning}
- Player UI language: ${lang}
- Manual directive: ${directiveText}
  (If a directive is present, it MUST strongly shape the mutation. Otherwise riff boldly on the trigger and existing lineage; avoid repeating earlier mutations, and use callbacks, contradictions, or consequences of earlier layers when they make the city stranger.)

PREVIOUS MUTATIONS (oldest -> newest, most recent ${recent.length}${history.length > recent.length ? ` of ${history.length}` : ''})
${lineageText}

LAST LAYER CODE (clipped; do not copy it)
${lastCode}

PLAYER CONTEXT (JSON)
${contextJson}

CLIENT PROMPT (trigger-specific brief + any player directive)
`;
  const tail = '\n\nReturn ONLY the single JSON mutation object now. No markdown, no code fences, no commentary.';
  const used = Buffer.byteLength(head + tail, 'utf8');
  const room = Math.max(0, MAX_PROMPT_BYTES - used);
  let promptBody = prompt || '(empty — rely on the trigger, directive, and lineage.)';
  if (Buffer.byteLength(promptBody, 'utf8') > room) promptBody = clipBytes(promptBody, room);
  return head + promptBody + tail;
}

function buildRetryPrompt(basePrompt, validationError, priorRaw) {
  const err = clipBytes(String(validationError || 'invalid output'), 300);
  const prior = clipBytes(String(priorRaw || '').replace(/\u0000/g, ''), 1200);
  return `${basePrompt}\n\n---\nCORRECTION REQUIRED (retry 1 of 1). Your previous reply failed validation: ${err}\nPrevious reply (clipped to ~1200 chars):\n${prior}\nReturn ONLY one valid JSON mutation object that fixes the problem and obeys the contract. No markdown, no code fences, no commentary.`;
}

// ---------------------------------------------------------------------------
// Mutation parsing, validation, normalization.
// ---------------------------------------------------------------------------

function toStr(v) {
  return v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v);
}

function normalizeMutation(obj) {
  if (!isPlainObject(obj)) throw new Error('output must be a JSON object');
  const rawName = toStr(obj.name).trim();
  const rawSummaryEn = toStr(obj.summary_en).trim();
  const rawSummaryDe = toStr(obj.summary_de).trim();
  const rawTickerEn = toStr(obj.ticker_en).trim();
  const rawTickerDe = toStr(obj.ticker_de).trim();
  const rawCss = toStr(obj.css).trim();
  const rawJs = toStr(obj.js).trim();

  const name = clipText(rawName, 32);
  const summaryEn = clipText(rawSummaryEn || rawSummaryDe, 200);
  const summaryDe = clipText(rawSummaryDe || rawSummaryEn, 200);
  const tickerEn = clipText(rawTickerEn, 80);
  const tickerDe = clipText(rawTickerDe, 80);

  if (!name) throw new Error('name is required (1-32 chars)');
  if (!summaryEn || !summaryDe) throw new Error('summary_en/summary_de is required (1-200 chars)');
  if (!rawCss && !rawJs) throw new Error('at least one of css or js must be non-empty');
  if (!rawJs) throw new Error('story mutations must include js (css-only visual layers are not accepted)');
  if (/<\/style/i.test(rawCss)) throw new Error('css must not contain a closing style tag');
  if (/<\/script/i.test(rawJs)) throw new Error('js must not contain a closing script tag');
  if (rawJs) {
    const forbidden = FORBIDDEN_JS_RE.exec(rawJs);
    if (forbidden) throw new Error(`js uses a forbidden API: ${forbidden[0]}`);
    if (/\b(?:E\s*\.\s*state|state|S)\s*\.\s*district\b/.test(rawJs)) {
      throw new Error('state has no .district field; read the current district from HALF_LIGHT_EVO.api.district and initialize immediately on load');
    }
    if (/\bNumber\s*\(\s*(?:[A-Za-z_$][\w$]*\s*\.\s*)?(?:relays|echoes)\b/.test(rawJs)) {
      throw new Error('state.relays and state.echoes are objects, not numbers; use HALF_LIGHT_EVO.api.relays and HALF_LIGHT_EVO.api.echoes for counts');
    }
  }

  const css = clipText(rawCss, 5000);
  const js = clipText(rawJs, 9000);
  if (js) {
    try {
      // Compile check only — never executed by the server.
      new Function(js);
    } catch (e) {
      const msg = e && e.message ? String(e.message) : 'syntax error';
      throw new Error(`js does not compile as a function body${rawJs.length > 9000 ? ' within the 9000-char limit' : ''}: ${msg}`);
    }
  }
  return {
    name,
    summary_en: summaryEn,
    summary_de: summaryDe,
    ticker_en: tickerEn,
    ticker_de: tickerDe,
    css,
    js,
  };
}

function parseModelMutation(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('model returned no text');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('model output did not contain a JSON object');
  let obj;
  try {
    obj = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new Error('model output was not valid JSON');
  }
  return normalizeMutation(obj);
}

function validateEvolveBody(body) {
  if (typeof body.trigger !== 'string') throw new AppError(400, 'invalid_trigger');
  const trigger = body.trigger.trim();
  if (!/^[a-z0-9_]{1,40}$/i.test(trigger)) throw new AppError(400, 'invalid_trigger');

  const lang = body.lang === undefined ? 'en' : body.lang;
  if (lang !== 'en' && lang !== 'de') throw new AppError(400, 'invalid_lang');

  const prompt = body.prompt === undefined ? '' : body.prompt;
  if (typeof prompt !== 'string') throw new AppError(400, 'invalid_prompt');
  if (prompt.includes('\u0000')) throw new AppError(400, 'invalid_prompt');
  if (prompt.length > 12000) throw new AppError(400, 'prompt_too_long');

  let directive = '';
  if (body.directive !== undefined && body.directive !== null) {
    if (typeof body.directive !== 'string') throw new AppError(400, 'invalid_directive');
    if (body.directive.includes('\u0000')) throw new AppError(400, 'invalid_directive');
    if (body.directive.length > 600) throw new AppError(400, 'directive_too_long');
    directive = body.directive.trim();
  }

  let context = body.context;
  if (context === undefined || context === null) context = {};
  if (!isPlainObject(context)) throw new AppError(400, 'invalid_context');
  let contextJson;
  try {
    contextJson = JSON.stringify(context);
  } catch {
    throw new AppError(400, 'invalid_context');
  }
  if (typeof contextJson !== 'string') throw new AppError(400, 'invalid_context');
  if (Buffer.byteLength(contextJson, 'utf8') > 8000) throw new AppError(400, 'context_too_large');

  return { trigger, lang, prompt, directive, contextJson };
}

// ---------------------------------------------------------------------------
// Opencode invocation (skipped entirely in EVOLVE_MOCK=1).
// ---------------------------------------------------------------------------

function killChildTree(child) {
  if (!child) return;
  try {
    if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
    else child.kill('SIGKILL');
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

async function callModel(promptText, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new AppError(504, 'timeout');

  let tmpDir;
  try {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'hl-evolve-'));
  } catch {
    throw new AppError(502, 'model_failed');
  }

  try {
    return await new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(OPENCODE_BIN, [
          'run',
          '--model',
          MODEL,
          '--format',
          'json',
          promptText,
        ], {
          cwd: tmpDir,
          env: process.env,
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: process.platform !== 'win32',
        });
      } catch {
        reject(new AppError(502, 'model_failed'));
        return;
      }
      activeChild = child;

      let settled = false;
      let stdout = '';
      let outBytes = 0;

      const finish = (err, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (activeChild === child) activeChild = null;
        if (err) reject(err);
        else resolve(value);
      };

      const timer = setTimeout(() => {
        killChildTree(child);
        finish(new AppError(504, 'timeout'));
      }, Math.max(1, remaining));

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        if (settled) return;
        outBytes += Buffer.byteLength(chunk, 'utf8');
        if (outBytes > MAX_STDOUT_BYTES) {
          killChildTree(child);
          finish(new AppError(502, 'model_failed'));
          return;
        }
        stdout += chunk;
      });
      child.stderr.on('data', () => { /* drain only; never expose stderr to clients */ });
      child.stderr.resume();

      child.on('error', () => {
        if (activeChild === child) activeChild = null;
        finish(new AppError(502, 'model_failed'));
      });

      child.on('close', (code) => {
        if (activeChild === child) activeChild = null;
        if (settled) return;
        if (code !== 0) {
          finish(new AppError(502, 'model_failed'));
          return;
        }
        let text = '';
        const clean = stdout.replace(/^\uFEFF/, '');
        for (const line of clean.split(/\r?\n/)) {
          const s = line.trim();
          if (!s) continue;
          let evt;
          try { evt = JSON.parse(s); } catch { continue; }
          if (evt && evt.type === 'text' && evt.part && typeof evt.part.text === 'string') {
            text += evt.part.text;
          }
        }
        finish(null, text);
      });
    });
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function generateWithModel(basePrompt) {
  const deadline = Date.now() + TIMEOUT_MS;
  let lastError = '';
  let lastRaw = '';

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const promptText = attempt === 1 ? basePrompt : buildRetryPrompt(basePrompt, lastError, lastRaw);
    const raw = await callModel(promptText, deadline);
    try {
      return { mutation: parseModelMutation(raw), mock: false };
    } catch (e) {
      lastError = e && e.message ? e.message : 'invalid output';
      lastRaw = raw;
      if (attempt === 1) continue;
      throw new AppError(502, 'invalid_model_output');
    }
  }
  throw new AppError(502, 'invalid_model_output');
}

// ---------------------------------------------------------------------------
// Lineage persistence + cumulative version builder.
// ---------------------------------------------------------------------------

function freshLineage() {
  return { nextVersion: 1, mutations: [], history: [] };
}

function loadHistoryEntry(h) {
  if (!isPlainObject(h) || !Number.isInteger(h.version) || h.version < 1) throw new Error('bad history entry');
  const dir = toStr(h.dir);
  return {
    version: h.version,
    name: toStr(h.name),
    summary_en: toStr(h.summary_en),
    summary_de: toStr(h.summary_de),
    trigger: toStr(h.trigger),
    lang: toStr(h.lang) || 'en',
    createdAt: toStr(h.createdAt),
    model: toStr(h.model),
    mock: h.mock === true,
    dir: /^_v[0-9]+$/.test(dir) ? dir : `_v${h.version}`,
  };
}

function loadMutation(m) {
  if (!isPlainObject(m) || !Number.isInteger(m.version) || m.version < 1) throw new Error('bad mutation entry');
  return {
    version: m.version,
    name: toStr(m.name),
    summary_en: toStr(m.summary_en),
    summary_de: toStr(m.summary_de),
    ticker_en: toStr(m.ticker_en),
    ticker_de: toStr(m.ticker_de),
    css: toStr(m.css),
    js: toStr(m.js),
    trigger: toStr(m.trigger),
    lang: toStr(m.lang) || 'en',
    createdAt: toStr(m.createdAt),
    model: toStr(m.model),
    mock: m.mock === true,
    elapsedMs: typeof m.elapsedMs === 'number' && Number.isFinite(m.elapsedMs) ? m.elapsedMs : 0,
  };
}

function normalizeLoadedLineage(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('invalid json');
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.mutations) || !Array.isArray(parsed.history)) {
    throw new Error('bad lineage shape');
  }
  if (!Number.isInteger(parsed.nextVersion) || parsed.nextVersion < 1) throw new Error('bad nextVersion');

  const mutations = parsed.mutations.map(loadMutation);
  const history = parsed.history.map(loadHistoryEntry);
  if (history.length && !mutations.length) throw new Error('history without mutations');
  if (!history.length && mutations.length) {
    for (const m of mutations) {
      history.push({
        version: m.version,
        name: m.name,
        summary_en: m.summary_en,
        summary_de: m.summary_de,
        trigger: m.trigger,
        lang: m.lang,
        createdAt: m.createdAt,
        model: m.model,
        mock: m.mock,
        dir: `_v${m.version}`,
      });
    }
  }
  mutations.sort((a, b) => a.version - b.version);
  history.sort((a, b) => a.version - b.version);
  return { nextVersion: parsed.nextVersion, mutations, history };
}

async function scanMaxDirVersion() {
  let entries;
  try {
    entries = await fsp.readdir(ROOT, { withFileTypes: true });
  } catch (e) {
    if (e && e.code === 'ENOENT') return 0;
    throw e;
  }
  let max = 0;
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const m = /^_v([0-9]+)$/.exec(ent.name);
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isSafeInteger(n) && n > max) max = n;
  }
  return max;
}

async function atomicWrite(filePath, content) {
  const tmpPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  );
  try {
    await fsp.writeFile(tmpPath, content, 'utf8');
    await fsp.rename(tmpPath, filePath);
  } catch (e) {
    await fsp.rm(tmpPath, { force: true }).catch(() => {});
    throw e;
  }
}

async function backupCorruptLineage() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let backup = path.join(ROOT, `lineage.corrupt-${stamp}.json`);
  for (let i = 1; ; i += 1) {
    try {
      await fsp.access(backup);
      backup = path.join(ROOT, `lineage.corrupt-${stamp}-${i}.json`);
    } catch {
      break;
    }
  }
  try {
    await fsp.rename(LINEAGE_PATH, backup);
    return backup;
  } catch {
    try {
      await fsp.copyFile(LINEAGE_PATH, backup);
      return backup;
    } catch {
      return null;
    }
  }
}

async function initLineage() {
  await fsp.mkdir(ROOT, { recursive: true });
  const maxDir = await scanMaxDirVersion();
  let loaded = null;
  let needsWrite = false;

  let raw;
  try {
    raw = await fsp.readFile(LINEAGE_PATH, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') needsWrite = true;
    else throw e;
  }

  if (raw !== undefined) {
    try {
      loaded = normalizeLoadedLineage(raw);
    } catch {
      const backup = await backupCorruptLineage();
      console.warn(`[lineage] corrupt lineage.json backed up to ${backup ? path.basename(backup) : '(backup failed)'}; starting fresh`);
      loaded = freshLineage();
      needsWrite = true;
    }
  }

  const base = loaded || freshLineage();
  const maxKnown = Math.max(
    0,
    ...base.mutations.map((m) => m.version),
    ...base.history.map((h) => h.version)
  );
  const mergedNext = Math.max(1, base.nextVersion, maxKnown + 1, maxDir + 1);
  if (mergedNext !== base.nextVersion) {
    base.nextVersion = mergedNext;
    needsWrite = true;
  }
  if (needsWrite) {
    try {
      await atomicWrite(LINEAGE_PATH, `${JSON.stringify(base, null, 2)}\n`);
    } catch (e) {
      console.warn(`[lineage] could not write lineage.json: ${e && e.code ? e.code : 'error'}`);
    }
  }
  return base;
}

async function readBaseFresh() {
  try {
    return await fsp.readFile(BASE_INDEX, 'utf8');
  } catch {
    throw new AppError(500, 'base_unavailable');
  }
}

function locateBaseAnchors(base) {
  const headIdx = base.indexOf('</head>');
  const bodyIdx = base.lastIndexOf('</body>');
  if (headIdx === -1 || bodyIdx === -1 || bodyIdx < headIdx) throw new AppError(500, 'base_unavailable');
  return { headIdx, bodyIdx };
}

function buildVersionHtml(base, anchors, mutations, manifest) {
  const manifestJson = JSON.stringify(manifest)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  let css = '';
  for (const m of mutations) {
    css += `/* _v${m.version} ${sanitizeComment(m.name)} */\n${m.css || ''}\n`;
  }
  const headInjection = `<script>window.__HL_EVOLUTION=${manifestJson};</script>\n<style id="hl-evolution-css">\n${css}</style>\n`;

  let jsInjection = '';
  for (const m of mutations) {
    jsInjection += `<script data-evo-version="${m.version}">(function(){try{\n${m.js || ''}\n}catch(e){console.error('[EVO _v${m.version}]',e);}})();</script>\n`;
  }

  const withHead = base.slice(0, anchors.headIdx) + headInjection + base.slice(anchors.headIdx);
  const bodyPos = withHead.lastIndexOf('</body>');
  if (bodyPos === -1) throw new AppError(500, 'base_unavailable');
  return withHead.slice(0, bodyPos) + jsInjection + withHead.slice(bodyPos);
}

async function findFreeVersion(start) {
  let n = Math.max(1, Number.isInteger(start) ? start : 1);
  for (;;) {
    if (n > MAX_VERSIONS) return n;
    const used = state.mutations.some((m) => m.version === n) || state.history.some((h) => h.version === n);
    if (!used) {
      try {
        await fsp.access(path.join(ROOT, `_v${n}`));
      } catch (e) {
        if (e && e.code === 'ENOENT') return n;
        return n;
      }
    }
    n += 1;
  }
}

function statusPayload() {
  return {
    ok: true,
    action: 'status',
    daemon: true,
    busy,
    version: latestVersion(),
    nextVersion: state.nextVersion,
    model: MODEL,
    lineage: publicLineage(state.history),
  };
}

async function handleEvolve(body) {
  if (busy) throw new AppError(409, 'busy');
  const input = validateEvolveBody(body);
  if (state.nextVersion > MAX_VERSIONS) throw new AppError(409, 'limit');

  busy = true;
  const started = Date.now();
  try {
    const base = await readBaseFresh();
    const anchors = locateBaseAnchors(base);
    const plannedVersion = state.nextVersion;
    const latest = latestVersion();

    let result;
    if (MOCK) {
      let normalized;
      try {
        normalized = normalizeMutation(mockRawMutation(plannedVersion));
      } catch {
        throw new AppError(502, 'invalid_model_output');
      }
      result = { mutation: normalized, mock: true };
    } else {
      const promptText = buildPrompt({
        version: plannedVersion,
        latest,
        trigger: input.trigger,
        lang: input.lang,
        prompt: input.prompt,
        directive: input.directive,
        contextJson: input.contextJson,
        history: state.history,
        lastMutation: state.mutations.length ? state.mutations[state.mutations.length - 1] : null,
      });
      result = await generateWithModel(promptText);
    }

    const normalized = result.mutation;
    const createdAt = new Date().toISOString();
    let version = plannedVersion;
    let versionDir = '';
    let candidateMutation = null;
    let historyEntry = null;
    let html = '';

    for (;;) {
      version = await findFreeVersion(version);
      if (version > MAX_VERSIONS) throw new AppError(409, 'limit');
      versionDir = path.join(ROOT, `_v${version}`);
      candidateMutation = {
        version,
        name: normalized.name,
        summary_en: normalized.summary_en,
        summary_de: normalized.summary_de,
        ticker_en: normalized.ticker_en,
        ticker_de: normalized.ticker_de,
        css: normalized.css,
        js: normalized.js,
        trigger: input.trigger,
        lang: input.lang,
        createdAt,
        model: MODEL,
        mock: result.mock,
        elapsedMs: 0,
      };
      historyEntry = {
        version,
        name: normalized.name,
        summary_en: normalized.summary_en,
        summary_de: normalized.summary_de,
        trigger: input.trigger,
        lang: input.lang,
        createdAt,
        model: MODEL,
        mock: result.mock,
        dir: `_v${version}`,
      };
      const lineageSoFar = [...state.history, historyEntry];
      const manifest = {
        version,
        dir: `_v${version}`,
        name: normalized.name,
        summary: { en: normalized.summary_en, de: normalized.summary_de },
        ticker: { en: normalized.ticker_en, de: normalized.ticker_de },
        trigger: input.trigger,
        lang: input.lang,
        createdAt,
        lineage: lineageSoFar.map((h) => ({
          version: h.version,
          name: h.name,
          summary_en: h.summary_en,
          summary_de: h.summary_de,
          trigger: h.trigger,
          createdAt: h.createdAt,
        })),
      };
      html = buildVersionHtml(base, anchors, [...state.mutations, candidateMutation], manifest);
      try {
        await fsp.mkdir(versionDir);
        break;
      } catch (e) {
        if (e && e.code === 'EEXIST') {
          version += 1;
          continue;
        }
        throw e;
      }
    }

    const indexPath = path.join(versionDir, 'index.html');
    try {
      await atomicWrite(indexPath, html);
    } catch (e) {
      await fsp.rm(versionDir, { recursive: true, force: true }).catch(() => {});
      throw e;
    }

    const elapsedMs = Math.max(0, Date.now() - started);
    candidateMutation.elapsedMs = elapsedMs;
    const newState = {
      nextVersion: version + 1,
      mutations: [...state.mutations, candidateMutation],
      history: [...state.history, historyEntry],
    };
    try {
      await atomicWrite(LINEAGE_PATH, `${JSON.stringify(newState, null, 2)}\n`);
    } catch (e) {
      await fsp.rm(versionDir, { recursive: true, force: true }).catch(() => {});
      throw e;
    }
    state = newState;

    console.log(
      `[evolve] _v${version} ${JSON.stringify(normalized.name)} trigger=${input.trigger} lang=${input.lang} mode=${result.mock ? 'mock' : 'model'} elapsed=${elapsedMs}ms`
    );

    return {
      ok: true,
      action: 'evolve',
      version,
      dir: `_v${version}`,
      url: `/_v${version}/?evo=1`,
      name: normalized.name,
      summary_en: normalized.summary_en,
      summary_de: normalized.summary_de,
      ticker_en: normalized.ticker_en,
      ticker_de: normalized.ticker_de,
      mock: result.mock,
      model: MODEL,
      elapsedMs,
      lineage: publicLineage(newState.history),
    };
  } finally {
    busy = false;
  }
}

// ---------------------------------------------------------------------------
// HTTP surface.
// ---------------------------------------------------------------------------

function sendJson(res, status, payload, extraHeaders) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    ...SECURITY_HEADERS,
    ...(extraHeaders || {}),
  });
  res.end(body);
}

function getPathname(req) {
  const url = req.url || '';
  if (!url.startsWith('/')) return null;
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

async function serveDefaultVersion(res) {
  if (DEFAULT_VERSION > 0) {
    const file = path.join(ROOT, `_v${DEFAULT_VERSION}`, 'index.html');
    try { await fsp.access(file); await serveHtml(res, file); return; } catch (e) {
      if (!e || !['ENOENT', 'ENOTDIR'].includes(e.code)) throw e;
    }
  }
  await serveHtml(res, BASE_INDEX);
}

async function serveHtml(res, filePath) {
  let data;
  try {
    data = await fsp.readFile(filePath);
  } catch (e) {
    if (e && ['ENOENT', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG', 'ELOOP'].includes(e.code)) {
      sendJson(res, 404, { ok: false, error: 'not_found' });
      return;
    }
    throw e;
  }
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': data.length,
    ...SECURITY_HEADERS,
  });
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const cl = req.headers['content-length'];
    if (cl !== undefined) {
      const n = Number(cl);
      if (Number.isFinite(n) && n > limit) {
        req.on('error', () => {});
        req.resume();
        reject(new AppError(413, 'payload_too_large'));
        return;
      }
    }
    let done = false;
    let size = 0;
    const chunks = [];
    const fail = (err) => {
      if (done) return;
      done = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        chunks.length = 0;
        fail(new AppError(413, 'payload_too_large'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', () => fail(new AppError(400, 'invalid_request')));
    req.on('aborted', () => fail(new AppError(400, 'invalid_request')));
  });
}

async function handleRequest(req, res) {
  try {
    const pathname = getPathname(req);
    const method = req.method || '';

    if (method === 'GET') {
      if (pathname === '/') {
        await serveDefaultVersion(res);
        return;
      }
      if (pathname === '/index.html') {
        await serveHtml(res, BASE_INDEX);
        return;
      }
      const vm = pathname === null ? null : /^\/_v([0-9]{1,9})(?:\/|\/index\.html)?$/.exec(pathname);
      if (vm) {
        await serveHtml(res, path.join(ROOT, `_v${vm[1]}`, 'index.html'));
        return;
      }
      sendJson(res, 404, { ok: false, error: 'not_found' });
      return;
    }

    if (pathname === '/api/evolve') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
        return;
      }
      let raw;
      try {
        raw = await readBody(req, MAX_BODY_BYTES);
      } catch (e) {
        if (e instanceof AppError) {
          sendJson(res, e.status, { ok: false, error: e.code });
          return;
        }
        throw e;
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        sendJson(res, 400, { ok: false, error: 'invalid_json' });
        return;
      }
      if (!isPlainObject(body)) {
        sendJson(res, 400, { ok: false, error: 'invalid_body' });
        return;
      }
      if (body.action === 'status') {
        sendJson(res, 200, statusPayload());
        return;
      }
      if (body.action !== 'evolve') {
        sendJson(res, 400, { ok: false, error: 'invalid_action' });
        return;
      }
      try {
        const payload = await handleEvolve(body);
        sendJson(res, 200, payload);
      } catch (e) {
        if (e instanceof AppError) {
          if (e.status >= 500) console.error(`[evolve] failed: ${e.code}`);
          sendJson(res, e.status, { ok: false, error: e.code });
        } else {
          throw e;
        }
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: 'not_found' });
  } catch (e) {
    if (!(e instanceof AppError)) {
      console.error(`[server] internal error: ${e && e.message ? e.message : 'unknown'}`);
    }
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: 'internal' });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}

async function start() {
  state = await initLineage();
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'internal' });
      else if (!res.writableEnded) res.end();
    });
  });
  server.on('clientError', (_err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  });
  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(PORT, HOST);
  });
  const addr = server.address();
  const shownPort = addr && typeof addr === 'object' ? addr.port : PORT;
  console.log(`[half//light] mutation daemon on http://${HOST}:${shownPort} root=${ROOT} mock=${MOCK ? 1 : 0} max=${MAX_VERSIONS}`);
  process.on('exit', () => {
    if (activeChild) killChildTree(activeChild);
  });
}

start().catch((e) => {
  console.error(`[half//light] failed to start: ${e && e.message ? e.message : 'unknown error'}`);
  process.exit(1);
});

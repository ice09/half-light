/* HALF//LIGHT — a terminal-scale open world. No dependencies, all in one file. */
(() => {
'use strict';

/* =========================================================================
   00 · LANGUAGE (EN / DE)
   ========================================================================= */
const LANG_KEY = 'halflight.lang';
function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'de' || q === 'en') return q;
    const v = localStorage.getItem(LANG_KEY);
    return v === 'de' ? 'de' : 'en';
  } catch (e) { return 'en'; }
}
let LANG = detectLang();
const T = (en, de) => (LANG === 'de' ? de : en);
const L = (en, de) => T(en, de);
const tx = v => (v && typeof v === 'object' ? (v[LANG] ?? v.en ?? '') : v);
const txL = (v, lang) => (v && typeof v === 'object' ? (v[lang] ?? v.en ?? '') : v);
function saveLang() { try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {} }

/* Pre-rendered scene SVGs, inlined from art/*.svg by build.mjs. */
const ART_LIBRARY = /*__ART_LIBRARY__*/{};

/* =========================================================================
   01 · CONSTANTS + WORLD GRID
   ========================================================================= */
const W = 220, H = 112, N = W * H;
const K = { FLOOR: 0, ROAD: 1, WALL: 2, WATER: 3, HAZ: 4, PLANT: 5, PLANK: 6, BRIDGE: 7 };
const CH = new Array(N).fill('▓');
const CL = new Array(N).fill('x');
const SOL = new Uint8Array(N).fill(1);
const KIND = new Uint8Array(N);
const HAZ = new Uint8Array(N);

const DISTRICTS = [
  { id:'static',   sector:'00', name:{en:'STATIC YARD',   de:'RAUSCHHOF'},       desc:{en:'dead air & rust',               de:'Tote Luft und Rost'},              rect:[2,2,62,41],      color:'#ffd08a' },
  { id:'helix',    sector:'01', name:{en:'HELIX SPIRE',   de:'HELIX-TURM'},      desc:{en:'clean hands, dirty ledger',     de:'Saubere Hände, dreckige Konten'},  rect:[63,2,144,41],    color:'#63e6f0' },
  { id:'gardens',  sector:'02', name:{en:'GLASS GARDENS', de:'GLASGÄRTEN'},      desc:{en:'everything green remembers',    de:'Alles Grüne erinnert sich'},       rect:[145,2,217,43],   color:'#7ef0b8' },
  { id:'capsule',  sector:'03', name:{en:'CAPSULE ROW',   de:'KAPSELZEILE'},     desc:{en:'home, supposedly',              de:'Zuhause, angeblich'},              rect:[2,42,62,109],    color:'#ff6b99' },
  { id:'underline',sector:'04', name:{en:'THE UNDERLINE', de:'DIE UNTERLINIE'},  desc:{en:'bright lights, no windows',     de:'Helle Lichter, keine Fenster'},    rect:[63,42,144,55],   color:'#b79dff' },
  { id:'bazaar',   sector:'05', name:{en:'NIGHT BAZAAR',  de:'NACHTBASAR'},      desc:{en:'everything is for sale, twice', de:'Alles ist zu verkaufen, zweimal'}, rect:[63,56,144,109],  color:'#ffe066' },
  { id:'rosen',    sector:'07', name:{en:'ROSEN HOUSE',   de:'ROSEN-HAUS'},      desc:{en:'empathy on the exam table',     de:'Empathie auf dem Prüfungstisch'},  rect:[184,45,197,77],  color:'#ff5fa2' },
  { id:'docks',    sector:'06', name:{en:'DROWNED DOCKS', de:'ERSOFFENE DOCKS'}, desc:{en:'the tide keeps receipts',       de:'Die Flut vergisst keine Rechnung'},rect:[145,44,217,109], color:'#7aa2ff' },
];
const DISTRICT = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));

function inb(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
function ID(x, y) { return y * W + x; }
function districtAt(x, y) {
  for (const d of DISTRICTS) {
    const r = d.rect;
    if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return d;
  }
  return null;
}
function tile(x, y, ch, cl, solid = 0, kind = K.FLOOR) {
  if (!inb(x, y)) return;
  const i = y * W + x;
  CH[i] = ch; CL[i] = cl; SOL[i] = solid ? 1 : 0; KIND[i] = kind; HAZ[i] = 0;
}
function putSolid(x, y, ch, cl) {
  if (!inb(x, y)) return;
  const i = y * W + x;
  CH[i] = ch; CL[i] = cl; SOL[i] = 1; KIND[i] = K.WALL; HAZ[i] = 0;
}
function fillTiles(x0, y0, x1, y1, ch, cl, solid = 0, kind = K.FLOOR) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tile(x, y, ch, cl, solid, kind);
}
function clearFloor(x0, y0, x1, y1, ch = '·', cl = 'm', keepRoads = true) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inb(x, y)) continue;
      const i = ID(x, y);
      if (keepRoads && (KIND[i] === K.ROAD || KIND[i] === K.BRIDGE || KIND[i] === K.PLANK)) continue;
      tile(x, y, ch, cl, 0, K.FLOOR);
    }
  }
}
function solidRow(x, y, str, cl) {
  for (let i = 0; i < str.length; i++) putSolid(x + i, y, str[i], cl);
}
function solidSegs(x, y, segs) {
  let xx = x;
  for (const [str, cl] of segs) for (const ch of str) putSolid(xx++, y, ch, cl);
}
function floorText(x, y, str, cl) {
  for (let i = 0; i < str.length; i++) tile(x + i, y, str[i], cl, 0, K.FLOOR);
}
function box(x, y, w, h, edgeCl, fillCl, fillCh = '▒', style = 'sharp') {
  const C = style === 'round' ? ['╭','╮','╰','╯','─','│'] : style === 'double' ? ['╔','╗','╚','╝','═','║'] : ['┌','┐','└','┘','─','│'];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const xx = x + i, yy = y + j;
      let ch, cl = fillCl;
      if (j === 0 && i === 0) { ch = C[0]; cl = edgeCl; }
      else if (j === 0 && i === w - 1) { ch = C[1]; cl = edgeCl; }
      else if (j === h - 1 && i === 0) { ch = C[2]; cl = edgeCl; }
      else if (j === h - 1 && i === w - 1) { ch = C[3]; cl = edgeCl; }
      else if (j === 0 || j === h - 1) { ch = C[4]; cl = edgeCl; }
      else if (i === 0 || i === w - 1) { ch = C[5]; cl = edgeCl; }
      else ch = fillCh;
      putSolid(xx, yy, ch, cl);
    }
  }
}
function center(text, width) {
  if (text.length >= width) return text.slice(0, width);
  const left = Math.floor((width - text.length) / 2);
  return ' '.repeat(left) + text + ' '.repeat(width - text.length - left);
}
function overlayText(x, y, width, text, cl) {
  const s = text.length > width ? text.slice(0, width) : text;
  const off = Math.floor((width - s.length) / 2);
  for (let i = 0; i < s.length; i++) if (s[i] !== ' ') putSolid(x + off + i, y, s[i], cl);
}

/* =========================================================================
   02 · SEEDED RNG + WORLD GENERATION
   ========================================================================= */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(0xC0FFEE);
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const pick = arr => arr[Math.floor(rng() * arr.length)];
const chance = p => rng() < p;

function baseFloor(d) {
  const [x0, y0, x1, y1] = d.rect;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const r = rng(), r2 = rng();
      let ch = '·', cl = 'm';
      switch (d.id) {
        case 'static':
          cl = r < .58 ? 'u' : r < .8 ? 'n' : 'm';
          ch = r2 < .62 ? '·' : r2 < .82 ? ',' : r2 < .93 ? "'" : '`';
          break;
        case 'capsule':
          cl = r < .7 ? 'f' : r < .9 ? 'm' : 'd';
          ch = r2 < .8 ? '·' : r2 < .93 ? ',' : "'";
          break;
        case 'bazaar':
          cl = r < .74 ? 'f' : r < .9 ? 'm' : 'd';
          ch = r2 < .8 ? '·' : r2 < .93 ? ',' : "'";
          break;
        case 'helix':
          cl = r < .72 ? 'B' : r < .9 ? 'd' : 'm';
          ch = r2 < .82 ? '·' : r2 < .93 ? ':' : '.';
          break;
        case 'gardens':
          if (r2 < .4) { ch = '"'; cl = 'e'; }
          else if (r2 < .68) { ch = ','; cl = 'e'; }
          else if (r2 < .78) { ch = '"'; cl = 'g'; }
          else if (r2 < .86) { ch = ','; cl = 'g'; }
          else if (r2 < .95) { ch = '·'; cl = 't'; }
          else { ch = '.'; cl = 'e'; }
          break;
        case 'docks':
          cl = r < .72 ? 'B' : r < .9 ? 'm' : 'd';
          ch = r2 < .8 ? '·' : r2 < .93 ? ',' : ':';
          break;
        case 'rosen':
          cl = r < .6 ? 't' : r < .86 ? 'f' : 'v';
          ch = r2 < .78 ? '·' : r2 < .92 ? ',' : '·';
          break;
        default:
          cl = r < .8 ? 'm' : 'd';
          ch = r2 < .82 ? '·' : r2 < .94 ? ',' : "'";
      }
      tile(x, y, ch, cl, 0, K.FLOOR);
    }
  }
}

function capsulePod(x, y, outCl, winCl, winCh = 'o') {
  box(x, y, 3, 3, outCl, 'd', '·', 'round');
  putSolid(x + 1, y + 1, winCh, winCl);
}

function buildCapsuleBase() {
  const out = ['a', 'p', 'c', 'v', 'o'];
  const wins = ['A', 'P', 'C', 'y', 'C'];
  for (let by = 45; by <= 104; by += 8) {
    for (let bx = 5; bx <= 53; bx += 11) {
      const r = rng();
      if (r < .5) {
        capsulePod(bx, by + 1, pick(out), pick(wins), pick(['o', '●', '▪']));
        capsulePod(bx + 5, by + 1, pick(out), pick(wins), pick(['o', '●', '▪']));
      } else if (r < .87) {
        const ec = pick(out);
        box(bx, by + 1, 7, 4, ec, 'f', '▒');
        const wc = pick(wins);
        putSolid(bx + 2, by + 2, 'o', wc); putSolid(bx + 3, by + 2, '·', ec); putSolid(bx + 4, by + 2, 'o', wc);
        putSolid(bx + 2, by + 3, '≡', ec); putSolid(bx + 3, by + 3, '◆', pick(wins)); putSolid(bx + 4, by + 3, '≡', ec);
      } else {
        const c1 = pick(['p', 'P', 'y', 'c', 'v']), c2 = pick(['A', 'y', 'C', 'o']);
        solidRow(bx + 1, by + 1, '▄▄▄▄▄', c1);
        solidRow(bx + 1, by + 2, '█≡≡≡█', c1); putSolid(bx + 3, by + 2, '◆', c2);
        solidRow(bx + 1, by + 3, '▀▀▀▀▀', c1);
      }
    }
  }
}

function buildBazaarBase() {
  const edgeCols = ['p', 'P', 'y', 'c', 'C', 'o', 'v'];
  const accCols = ['y', 'C', 'P', 'o', 'v', 'A'];
  for (let by = 58; by + 4 <= 109; by += 6) {
    for (let bx = 65; bx + 6 <= 142; bx += 8) {
      const r = rng();
      if (r < .13) continue;
      const w = rng() < .42 ? 5 : 4, h = rng() < .5 ? 3 : 2;
      const ox = bx + (rng() < .5 ? 0 : 1), oy = by + (rng() < .5 ? 0 : 1);
      const c1 = pick(edgeCols), c2 = pick(accCols);
      if (h === 2) {
        solidRow(ox, oy, '▄'.repeat(w), c1);
        let row = '█' + '≡'.repeat(w - 2) + '█';
        solidRow(ox, oy + 1, row, c1);
        for (let i = 1; i < w - 1; i++) putSolid(ox + i, oy + 1, i === Math.floor((w - 1) / 2) ? '◆' : '≡', c2);
      } else {
        box(ox, oy, w, 3, c1, 'f', '▒');
        const mid = oy + 1;
        putSolid(ox + 1, mid, '◆', c2); putSolid(ox + w - 2, mid, '◆', c2);
        for (let i = 2; i < w - 2; i++) putSolid(ox + i, mid, i % 2 ? '≡' : '░', i % 2 ? c2 : c1);
      }
    }
  }
}

function glassTower(x, y, w, h, edgeCl, glassCl, accentCl, style) {
  box(x, y, w, h, edgeCl, glassCl, '▒', style === 1 ? 'double' : 'sharp');
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const k = (i * 3 + j * 5 + style * 7 + w) % 11;
      if (k < 2) putSolid(x + i, y + j, '◆', accentCl);
      else if (k < 5) putSolid(x + i, y + j, '░', glassCl === 't' ? 'c' : glassCl);
      else putSolid(x + i, y + j, '▒', glassCl);
    }
  }
  putSolid(x + 1, y + 1, '◆', accentCl);
}

function buildHelixBase() {
  const edges = ['c', 'b', 'w', 'v', 'C'];
  const glasses = ['t', 'B', 'b'];
  const accents = ['C', 'v', 'y', 'A', 'b'];
  for (let by = 4; by <= 33; by += 9) {
    for (let bx = 66; bx <= 132; bx += 14) {
      if (by <= 22 && by + 7 >= 20) continue;
      if (bx <= 105 && bx + 11 >= 103) continue;
      if (rng() < .12) continue;
      const w = ri(6, 10), h = ri(4, 5);
      const ox = bx + 1 + ri(0, 10 - w), oy = by + 1 + ri(0, 6 - h);
      glassTower(ox, oy, w, h, pick(edges), pick(glasses), pick(accents), rng() < .35 ? 1 : 0);
    }
  }
}

function gardenGlasshouse(x, y, w, h, edgeCl) {
  box(x, y, w, h, edgeCl, 't', '▒', 'round');
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const k = (i * 5 + j * 7 + w) % 10;
      if (k === 0) putSolid(x + i, y + j, '*', j === 1 ? 'y' : 'G');
      else if (k === 4) putSolid(x + i, y + j, 'o', 'g');
      else if (k % 2 === 0) putSolid(x + i, y + j, '░', 'e');
      else putSolid(x + i, y + j, '▒', 't');
    }
  }
}
function gardenPond(cx, cy, rx, ry) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx + .2) + (dy * dy) / (ry * ry + .2) <= 1.05) {
        const water = (dx + dy + 20) % 3 === 0 ? 'S' : 's';
        tile(cx + dx, cy + dy, '≈', water, 1, K.WATER);
      }
    }
  }
  tile(cx - 1, cy, 'o', 'G', 1, K.WATER);
  if (rx > 2) tile(cx + 1, cy + 0, 'o', 'g', 1, K.WATER);
}
function buildGardensBase() {
  for (let by = 4; by <= 35; by += 9) {
    for (let bx = 149; bx <= 201; bx += 13) {
      if (by <= 22 && by + 7 >= 20) continue;
      if (bx <= 183 && bx + 9 >= 181) continue;
      const r = rng();
      if (r < .48) {
        const w = ri(6, 8), h = ri(3, 4);
        gardenGlasshouse(bx + ri(0, 9 - w), by + ri(0, 7 - h), w, h, pick(['g', 'G', 'c', 'y']));
      } else if (r < .76) {
        const rx = ri(2, 3), ry = 1;
        gardenPond(bx + ri(rx + 1, 8 - rx), by + ri(1, 5), rx, ry);
      } else {
        const n = ri(4, 7);
        for (let k = 0; k < n; k++) {
          const tx = bx + ri(1, 8), ty = by + ri(1, 5);
          if (!SOL[ID(tx, ty)]) tile(tx, ty, '♣', rng() < .3 ? 'G' : 'g', 1, K.PLANT);
        }
      }
    }
  }
}

function container(x, y, w, cl) {
  solidRow(x, y, '▄'.repeat(w), cl);
  let row = '█';
  for (let i = 1; i < w - 1; i++) row += i % 2 ? '▤' : '≡';
  row += '█';
  solidRow(x, y + 1, row, cl);
}
function buildDocksBase() {
  const cols = ['r', 'b', 'y', 'o', 'c', 'v', 'P', 'C'];
  for (let by = 47; by <= 89; by += 7) {
    for (let bx = 147; bx <= 169; bx += 11) {
      if (by <= 80 && by + 4 >= 78) continue;
      const r = rng();
      if (r < .2) continue;
      if (r < .72) {
        const w1 = ri(4, 5), x1 = bx + ri(0, 8 - w1), y1 = by + ri(0, 3);
        container(x1, y1, w1, pick(cols));
        if (rng() < .72) {
          const w2 = ri(4, 5), x2 = bx + ri(0, 8 - w2), y2 = by + ri(0, 3);
          if (Math.abs(y2 - y1) >= 2 || Math.abs(x2 - x1) >= w1) container(x2, y2, w2, pick(cols));
        }
      } else {
        const w = ri(6, 8), h = ri(3, 4);
        const sx = bx + ri(0, 8 - w), sy = by + ri(0, 5 - h);
        box(sx, sy, w, h, pick(['b', 'c', 'B', 'm']), 'B', '▒', rng() < .4 ? 'double' : 'sharp');
        for (let i = 1; i < w - 1; i += 2) putSolid(sx + i, sy + 1, '≡', rng() < .5 ? 'b' : 't');
      }
    }
  }
}

function scrapHeap(cx, cy, w, h) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const nx = (i - (w - 1) / 2) / (w / 2), ny = (j - (h - 1) / 2) / (h / 2);
      if (nx * nx * .85 + ny * ny <= 1.08 && rng() < .84) {
        const ch = pick(['▓', '▒', '░', '#', '▚', '▞', '▒']);
        let cl = pick(['n', 'u', 'd', 'B', 'n', 'r', 'c']);
        if (rng() < .07) cl = pick(['P', 'C', 'y']);
        tile(cx - (w >> 1) + i, cy - (h >> 1) + j, ch, cl, 1, K.WALL);
      }
    }
  }
}
function buildStaticBase() {
  for (let by = 4; by <= 36; by += 8) {
    for (let bx = 5; bx <= 49; bx += 11) {
      if (by <= 22 && by + 5 >= 20) continue;
      if (bx <= 33 && bx + 8 >= 31) continue;
      if (bx + 8 >= 39 && by + 5 >= 23) continue;
      if (bx >= 40 && by >= 23) continue;
      const r = rng();
      if (r < .34) {
        scrapHeap(bx + ri(4, 5), by + ri(2, 3), ri(5, 7), ri(3, 4));
      } else if (r < .6) {
        const w = ri(5, 7), h = ri(3, 4);
        const sx = bx + ri(0, 8 - w), sy = by + ri(0, 5 - h);
        box(sx, sy, w, h, pick(['n', 'B', 'd', 'm']), 'u', '▒', rng() < .3 ? 'double' : 'sharp');
        for (let i = 1; i < w - 1; i += 2) putSolid(sx + i, sy + 1, '≡', rng() < .5 ? 'a' : 'r');
      } else if (r < .8) {
        const ax = bx + ri(2, 5), ay = by + ri(1, 2);
        solidRow(ax, ay, '╲│╱', 'a');
        solidRow(ax, ay + 1, '─╳─', 'r');
        solidRow(ax, ay + 2, '╱│╲', rng() < .5 ? 'a' : 'n');
      } else {
        const px = bx + ri(2, 4), py = by + ri(2, 3);
        for (let i = 0; i < 3; i++) if (rng() < .7) tile(px + i, py, '≈', rng() < .3 ? 'S' : 's', 1, K.WATER);
      }
    }
  }
}

function roadH(y0) {
  for (let x = 2; x <= 217; x++) {
    tile(x, y0, '·', 'm', 0, K.ROAD);
    tile(x, y0 + 1, '─', 'R', 0, K.ROAD);
    tile(x, y0 + 2, '·', 'm', 0, K.ROAD);
  }
}
function roadV(x0) {
  for (let y = 2; y <= 109; y++) {
    for (let k = 0; k < 3; k++) {
      const x = x0 + k, i = ID(x, y), wasRoad = KIND[i] === K.ROAD;
      if (k === 1) {
        const cross = wasRoad && CH[i] === '─';
        tile(x, y, cross ? '┼' : '│', 'R', 0, K.ROAD);
      } else if (wasRoad && CH[i] === '─') {
        tile(x, y, '─', 'R', 0, K.ROAD);
      } else {
        tile(x, y, '·', 'm', 0, K.ROAD);
      }
    }
  }
}

function drawUnderline() {
  // promenade
  for (let y = 44; y <= 54; y++) {
    for (let x = 64; x <= 143; x++) {
      const r = rng();
      tile(x, y, '·', r < .76 ? 'm' : (r < .9 ? 'd' : 'f'), 0, K.FLOOR);
    }
  }
  for (let x = 64; x <= 143; x++) tile(x, 49, x % 9 === 0 ? '┼' : '─', 'v', 0, K.FLOOR);
  // walls (sides + top rows 42/43 + bottom row 55)
  for (let y = 42; y <= 55; y++) { putSolid(63, y, '║', 'v'); putSolid(144, y, '║', 'v'); }
  for (let x = 64; x <= 143; x++) {
    putSolid(x, 42, '═', 'v'); putSolid(x, 43, '═', 'v'); putSolid(x, 55, '═', 'v');
  }
  // neon signs written on the walls
  const topSigns = [[65,'ARCADE·24H','P'],[76,'LINE·0','C'],[88,'SYNTH','y'],[94,'//','P'],[97,'HOTEL','C'],[106,'NOODLES','y'],[114,'24H','P'],[125,'PACHINKO','C'],[134,'OPEN','y']];
  for (const [sx, text, cl] of topSigns) for (let i = 0; i < text.length; i++) putSolid(sx + i, 42, text[i], cl);
  const botSigns = [[65,'RAMEN','y'],[71,'·BAR','P'],[88,'REPAIR','C'],[95,'//','P'],[98,'TATTOO','y'],[107,'CASH','C'],[112,'·4·CHIPS','P'],[126,'ARCADE','y'],[133,'EXIT','C']];
  for (const [sx, text, cl] of botSigns) for (let i = 0; i < text.length; i++) putSolid(sx + i, 55, text[i], cl);
  // entries (top rows 42+43 and bottom row 55)
  const openings = [[82, 87], [103, 105], [119, 124]];
  for (const [a, b] of openings) {
    for (let x = a; x <= b; x++) {
      tile(x, 42, '·', 'm', 0, K.FLOOR);
      tile(x, 43, '·', 'm', 0, K.FLOOR);
      tile(x, 55, '·', 'm', 0, K.FLOOR);
    }
  }
}

function drawWater() {
  // drowned docks bay + southern harbor
  for (let y = 2; y <= 109; y++) {
    for (let x = 145; x <= 217; x++) {
      const bay = x >= 198 && y >= 58;
      const south = y >= 99 && x >= 185;
      if (!bay && !south) continue;
      const r = rng();
      const ch = r < .82 ? '≈' : (r < .92 ? '~' : '≈');
      tile(x, y, ch, r < .16 ? 'S' : (r < .5 ? 's' : 't'), 1, K.WATER);
    }
  }
  // ghost boats: a single bright sail reads cleanly against the ≈ water
  const boats = [[204, 67, '▲', 'C'], [207, 91, '▲', 'S'], [194, 104, '▲', 'w'], [214, 96, '▲', 'p'], [212, 104, '▲', 'S']];
  for (const [x, y, ch, cl] of boats) { if (inb(x, y)) tile(x, y, ch, cl, 1, K.WATER); }
}

function drawCompounds() {
  // ---- CAPSULE ROW ----
  drawHome();
  drawLaundromat();
  drawVault();

  // ---- NIGHT BAZAAR ----
  clearFloor(84, 82, 101, 95, '·', 'm');
  clearFloor(112, 82, 126, 92, '·', 'm');
  clearFloor(101, 84, 102, 88, '·', 'm');
  clearFloor(106, 84, 112, 88, '·', 'm');
  clearFloor(91, 81, 93, 82, '·', 'm');
  clearFloor(110, 81, 113, 82, '·', 'm');
  floorText(93, 84, '·≡·≡·≡·≡·', 'p');
  floorText(85, 92, '·≡·≡·≡·', 'y');
  floorText(116, 90, '·RELAY·', 'c');
  // Mama Volt's workshop
  box(85, 85, 9, 6, 'o', 'f', '▒');
  overlayText(86, 86, 7, 'MAMA', 'A');
  overlayText(86, 87, 7, 'VOLT', 'P');
  for (let x = 86; x <= 92; x++) {
    putSolid(x, 88, x % 2 === 0 ? '●' : '≡', x % 2 === 0 ? 'A' : 'o');
    putSolid(x, 89, x % 2 === 0 ? '≡' : '▒', x % 2 === 0 ? 'p' : 'm');
  }
  // radio kiosk
  box(115, 83, 9, 4, 'C', 't', '▒');
  overlayText(116, 84, 7, 'RADIO·9', 'C');
  overlayText(116, 85, 7, 'ON··AIR', 'y');

  // ---- HELIX SPIRE ----
  clearFloor(96, 4, 126, 19, '·', 'B', true);
  solidRow(100, 7, '┌─────────────────────┐', 'c');
  solidRow(100, 8, '│' + ('▒░'.repeat(10) + '▒') + '│', 't');
  solidRow(100, 9, '│▒▒┌───────────────┐▒▒│', 'c');
  solidSegs(100, 10, [['│▒▒│', 'c'], [center('H E L I X', 15), 'w'], ['│▒▒│', 'c']]);
  solidSegs(100, 11, [['│▒▒│', 'c'], [center('CARRIER CORE', 15), 'C'], ['│▒▒│', 'c']]);
  solidRow(100, 12, '│▒▒└───────────────┘▒▒│', 'c');
  solidRow(100, 13, '│' + ('▒░'.repeat(10) + '▒') + '│', 't');
  solidRow(100, 14, '└─────────────────────┘', 'c');
  putSolid(106, 8, '◆', 'C'); putSolid(116, 8, '◆', 'v');
  putSolid(106, 13, '◆', 'v'); putSolid(116, 13, '◆', 'C');
  putSolid(100, 10, '◆', 'C'); putSolid(122, 10, '◆', 'C');
  putSolid(100, 11, '◆', 'v'); putSolid(122, 11, '◆', 'v');
  clearFloor(96, 23, 126, 34, '·', 'B', true);
  floorText(108, 28, '·RELAY·', 'c');
  for (let x = 96; x <= 126; x += 2) tile(x, 23, '·', 'c', 0, K.FLOOR);

  // ---- GLASS GARDENS ----
  gardenMix(152, 5, 180, 19);
  drawGlasshouse();
  gardenMix(154, 23, 180, 35);
  for (let y = 23; y <= 35; y++) for (let x = 168; x <= 170; x++) tile(x, y, '·', 'B', 0, K.FLOOR);
  for (let x = 154; x <= 180; x++) tile(x, 32, '·', 'B', 0, K.FLOOR);
  floorText(166, 27, '·RELAY·', 'c');
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if ((dx * dx) / 16 + (dy * dy) / 4 <= 1.05) {
        const xx = 161 + dx, yy = 28 + dy;
        if (plazaPathGuard(xx, yy)) tile(xx, yy, '≈', (dx + dy + 20) % 3 === 0 ? 'S' : 's', 1, K.WATER);
      }
    }
  }
  tile(160, 28, 'o', 'G', 1, K.WATER); tile(163, 29, 'o', 'G', 1, K.WATER); tile(162, 27, 'o', 'g', 1, K.WATER);

  // ---- DROWNED DOCKS ----
  clearFloor(149, 60, 175, 77, '·', 'B');
  // freight warehouse
  box(152, 62, 19, 10, 'b', 't', '▒');
  for (let x = 153; x <= 169; x++) putSolid(x, 63, x % 2 ? '≡' : '░', 't');
  overlayText(153, 64, 17, 'PIER 9', 'w');
  overlayText(153, 65, 17, 'PACIFIC FREIGHT', 'C');
  for (let x = 153; x <= 169; x++) putSolid(x, 66, x % 2 ? '░' : '≡', 'b');
  overlayText(153, 67, 17, 'EST · 2077', 'y');
  for (let y = 68; y <= 70; y++) {
    for (let x = 153; x <= 169; x++) {
      const k = (x + y * 2) % 5;
      putSolid(x, y, k === 0 ? '▤' : k === 2 ? '≡' : (k === 4 ? '░' : '▒'), k === 0 ? 'b' : (k === 4 ? 't' : 'b'));
    }
  }
  putSolid(153, 63, '◆', 'C'); putSolid(169, 63, '◆', 'C'); putSolid(153, 70, '◆', 'C'); putSolid(169, 70, '◆', 'C');
  floorText(155, 75, 'TIDE·RELAY', 'c');
  // pier deck
  for (let y = 81; y <= 84; y++) for (let x = 200; x <= 215; x++) tile(x, y, '═', 'n', 0, K.PLANK);
  for (const px of [200, 205, 210, 215]) tile(px, 81, '╬', 'n', 0, K.PLANK);
  for (const px of [200, 208, 215]) tile(px, 84, '╬', 'n', 0, K.PLANK);
  // lighthouse + its little walkway
  for (let y = 73; y <= 77; y++) { tile(211, y, '║', 'n', 0, K.PLANK); tile(212, y, '║', 'n', 0, K.PLANK); }
  box(210, 67, 5, 6, 'b', 't', '▒');
  solidRow(211, 68, '░●░', 'c'); putSolid(212, 68, '●', 'y');
  putSolid(211, 69, '▒', 'b'); putSolid(212, 69, '░', 't'); putSolid(213, 69, '▒', 'b');
  putSolid(211, 70, '▒', 't'); putSolid(212, 70, '║', 'b'); putSolid(213, 70, '▒', 't');
  putSolid(211, 71, '░', 'b'); putSolid(212, 71, '▒', 't'); putSolid(213, 71, '░', 'b');

  // ---- STATIC YARD ----
  clearFloor(40, 24, 61, 39, '·', 'u');
  clearFloor(46, 23, 54, 24, '·', 'u');
  // signal wave doodles on the ground
  floorText(43, 27, '((', 'r'); floorText(57, 27, '))', 'r');
  floorText(43, 30, '(((', 'p'); floorText(56, 30, ')))', 'p');
  // lattice mast (11 x 7 at 45..55, 25..31)
  const mast = ['  ╲  │  ╱  ', '   ╲ │ ╱   ', '    ╲│╱    ', '─────╳─────', '    ╱│╲    ', '   ╱ │ ╲   ', '  ╱  │  ╲  '];
  for (let j = 0; j < mast.length; j++) solidRow(45, 25 + j, mast[j], j === 3 ? 'r' : 'a');
  putSolid(50, 28, '╳', 'P'); putSolid(50, 27, '│', 'A'); putSolid(50, 29, '│', 'A');
  // Dead Air control shed
  solidRow(46, 33, '┌────────┐', 'A');
  solidSegs(46, 34, [['│', 'A'], ['DEAD·AIR', 'w'], ['│', 'A']]);
  solidRow(46, 35, '│▒░▒░▒░▒│', 'o');
  solidRow(46, 36, '│░▒░▒░▒░│', 'r');
  solidRow(46, 37, '└────────┘', 'A');
}

function plazaPathGuard(x, y) {
  // keep the garden paths (vertical x=168..170, horizontal y=32) clear of pond
  return !(x >= 168 && x <= 170) && y !== 32;
}

function gardenMix(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const r = rng(), r2 = rng();
      let ch = '.', cl = 'e';
      if (r < .36) { ch = '"'; cl = 'e'; }
      else if (r < .6) { ch = ','; cl = 'e'; }
      else if (r < .68) { ch = '.'; cl = 't'; }
      else if (r < .78) { ch = '"'; cl = r2 < .5 ? 'g' : 'e'; }
      else if (r < .86) { ch = ','; cl = 'e'; }
      else if (r < .94) { ch = '♣'; cl = 'g'; } // will not stay solid: replace below for solids
      if (ch === '♣') { tile(x, y, '·', 't', 0, K.FLOOR); }
      else tile(x, y, ch, cl, 0, K.FLOOR);
    }
  }
}

function drawHome() {
  clearFloor(8, 83, 24, 94, '·', 'm');
  capsulePod(12, 85, 'P', 'A', 'o');
  capsulePod(18, 85, 'C', 'C', '●');
  capsulePod(10, 91, 'y', 'y', '▪');
  floorText(12, 88, '13B', 'P');
  floorText(20, 90, '·≡·', 'p');
}
function drawLaundromat() {
  clearFloor(39, 61, 55, 77, '·', 'm');
  box(42, 63, 11, 9, 'a', 'f', '▒');
  overlayText(43, 64, 9, 'SPIN·CITY', 'A');
  overlayText(43, 65, 9, '24H·OPEN·', 'y');
  for (let y = 66; y <= 70; y++) {
    for (let x = 43; x <= 51; x++) {
      const ix = x - 43, iy = y - 66;
      if (ix % 2 === 0 && iy % 2 === 0) putSolid(x, y, 'o', 'C');
      else if (ix % 2 === 1 && iy % 2 === 1) putSolid(x, y, '≡', 'c');
      else putSolid(x, y, '░', 'f');
    }
  }
  floorText(44, 74, '·RELAY·', 'p');
}
function drawVault() {
  clearFloor(51, 96, 59, 105, '·', 'f');
  floorText(52, 96, 'NO·DOOR', 'v');
  box(52, 98, 7, 7, 'v', 'x', '▓', 'round');
  for (let y = 100; y <= 102; y++) for (let x = 54; x <= 56; x++) tile(x, y, '·', 'v', 0, K.FLOOR);
  for (const [mx, my] of [[55, 98], [52, 101], [58, 101], [55, 104]]) putSolid(mx, my, '╬', 'P');
}
function drawGlasshouse() {
  const x = 155, y = 7, iw = 23;
  solidRow(x, y, '╭' + '─'.repeat(iw) + '╮', 'g');
  const fillRow = (yy, cl) => {
    const pattern = ('░▒'.repeat(12)).slice(0, iw);
    solidRow(x + 1, yy, '│' + pattern + '│', 'g');
    for (let i = 1; i <= iw; i++) putSolid(x + i, yy, pattern[i - 1], cl);
  };
  fillRow(y + 1, 't');
  solidSegs(x + 1, y + 2, [['│', 'g'], ['░', 't'], ['┌' + '─'.repeat(19) + '┐', 'C'], ['░', 't'], ['│', 'g']]);
  solidSegs(x + 1, y + 3, [['│', 'g'], ['░', 't'], ['│', 'C'], [center('E D E N', 19), 'G'], ['│', 'C'], ['░', 't'], ['│', 'g']]);
  solidSegs(x + 1, y + 4, [['│', 'g'], ['░', 't'], ['│', 'C'], [center('SEED VAULT · 07', 19), 'y'], ['│', 'C'], ['░', 't'], ['│', 'g']]);
  solidSegs(x + 1, y + 5, [['│', 'g'], ['░', 't'], ['│', 'C'], [center('GLASS GARDENS', 19), 'G'], ['│', 'C'], ['░', 't'], ['│', 'g']]);
  solidSegs(x + 1, y + 6, [['│', 'g'], ['░', 't'], ['└' + '─'.repeat(19) + '┘', 'C'], ['░', 't'], ['│', 'g']]);
  fillRow(y + 7, 'e');
  fillRow(y + 8, 't');
  fillRow(y + 9, 'e');
  solidRow(x, y + 10, '╰' + '─'.repeat(iw) + '╯', 'g');
  putSolid(x + 5, y + 1, '*', 'G'); putSolid(x + 16, y + 1, 'o', 'y');
  putSolid(x + 6, y + 7, '*', 'G'); putSolid(x + 14, y + 8, 'o', 'y'); putSolid(x + 19, y + 9, '*', 'G');
  putSolid(167, y + 10, '╧', 'G');
}

function scatterHazards() {
  const centers = [
    [10, 10, 4, 3], [22, 17, 3, 2], [38, 10, 4, 2], [56, 12, 3, 3],
    [12, 31, 3, 2], [25, 30, 4, 2], [37, 34, 3, 2], [8, 18, 2, 2],
    [24, 39, 3, 2], [34, 15, 2, 2], [54, 18, 2, 2], [17, 24, 2, 2],
  ];
  const blocked = (x, y) => {
    if (x < 3 || x > 61 || y < 3 || y > 40) return true;
    if (x >= 39 && y >= 23) return true; // tower compound + access
    if (y >= 20 && y <= 22) return true; // H1
    if (x >= 31 && x <= 33) return true; // V1
    if (x >= 5 && x <= 9 && y >= 34 && y <= 38) return true; // echo spot
    if (x >= 57 && x <= 61 && y >= 4 && y <= 8) return true; // echo spot
    return false;
  };
  for (const [cx, cy, w, h] of centers) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = cx - (w >> 1) + i, y = cy - (h >> 1) + j;
        if (blocked(x, y)) continue;
        const nx = (i - (w - 1) / 2) / (w / 2 + .1), ny = (j - (h - 1) / 2) / (h / 2 + .1);
        if (nx * nx + ny * ny > 1.15 || rng() > .86) continue;
        const idx = ID(x, y);
        if (SOL[idx] || KIND[idx] === K.ROAD || KIND[idx] === K.WATER) continue;
        const cl = pick(['r', 'P', 'r', 'p']);
        tile(x, y, '!', cl, 0, K.HAZ);
        HAZ[idx] = 1;
      }
    }
  }
}

function buildStormCache() {
  // North-east Static Yard: a walled storm cache (high-value echo) with a risky
  // hazard belt in front, safe lanes around it and a cracked west wall to blink through.
  for (let y = 4; y <= 13; y++) for (let x = 52; x <= 62; x++) {
    if (x <= 55 && y <= 7) continue; // keep the old tenement block west of the cache
    tile(x, y, '·', 'u', 0, K.FLOOR);
  }
  box(57, 4, 5, 4, 'n', 'u', '▒', 'sharp');
  for (let y = 4; y <= 7; y++) putSolid(62, y, '▓', 'n'); // thick east wall keeps blink landings inside
  clearFloor(58, 5, 60, 6, '·', 'u', true);
  tile(59, 7, '·', 'u', 0, K.FLOOR);          // south door
  putSolid(57, 6, '▚', 'A');                    // cracked west wall: blink clue
  for (let y = 9; y <= 11; y++) for (let x = 56; x <= 60; x++) {
    tile(x, y, '!', ((x + y) % 3 === 0 ? 'P' : 'r'), 0, K.HAZ); HAZ[ID(x, y)] = 1;
  }
  // guaranteed safe lanes west and east of the hazard belt
  for (let y = 8; y <= 13; y++) {
    tile(54, y, '·', 'u', 0, K.FLOOR);
    tile(55, y, '·', 'u', 0, K.FLOOR);
    tile(61, y, '·', 'u', 0, K.FLOOR);
  }
  floorText(51, 8, 'CRACK↗', 'y');              // hint at the alley leading to the cracked wall
}

function ensureSpot(x, y, cl = 'm', radius = 1) {
  const i = ID(x, y);
  if (!SOL[i]) return;
  clearFloor(x - radius, y - radius, x + radius, y + radius, '·', cl, true);
}

function drawRosenQuarter() {
  // gated block in the Drowned Docks: lobby, Voigt-Kampff/opera rooms, kipple room, hidden back room
  clearFloor(184, 45, 197, 77, '·', 't', false);
  for (let x = 184; x <= 197; x++) { putSolid(x, 45, '═', 'v'); putSolid(x, 77, '═', 'v'); }
  for (let y = 46; y <= 76; y++) { putSolid(184, y, '║', 'v'); putSolid(197, y, '║', 'v'); }
  putSolid(184, 45, '╔', 'P'); putSolid(197, 45, '╗', 'P'); putSolid(184, 77, '╚', 'P'); putSolid(197, 77, '╝', 'P');
  for (let x = 185; x <= 196; x++) {
    if (x !== 188 && x !== 194) putSolid(x, 57, '─', 'P');
    if (x !== 189 && x !== 190) putSolid(x, 65, '─', 'P');
  }
  for (let y = 46; y <= 56; y++) putSolid(191, y, '│', 'P');
  for (let y = 66; y <= 76; y++) if (y !== 72) putSolid(191, y, '│', 'P');
  putSolid(184, 61, '▤', 'C');
  putSolid(191, 72, '▤', 'P');
  overlayText(184, 77, 14, 'ROSEN·HOUSE', 'P');
  floorText(186, 59, '·ROSEN·', 'P');
  floorText(193, 63, 'V-K', 'C');
  // decor (kept off door/aisle columns)
  putSolid(186, 47, '▤', 'y'); putSolid(187, 47, '▤', 'y');
  putSolid(193, 47, '◆', 'P'); putSolid(195, 47, '◆', 'C');
  putSolid(185, 67, '▒', 'm'); putSolid(186, 67, '░', 'n'); putSolid(186, 68, '▒', 'm');
  putSolid(192, 74, '▤', 'v'); putSolid(193, 74, '▤', 'v');
  floorText(186, 55, 'OWL', 'P');
  floorText(193, 55, 'ARIA', 'C');
}
function generateWorld() {
  rng = mulberry32(0xC0FFEE);
  fillTiles(0, 0, W - 1, H - 1, '▓', 'x', 1, K.WALL);
  for (const d of DISTRICTS) if (d.id !== 'rosen') baseFloor(d);
  buildCapsuleBase();
  buildBazaarBase();
  buildHelixBase();
  buildGardensBase();
  buildDocksBase();
  buildStaticBase();
  drawWater();
  drawUnderline();
  roadH(20); roadH(78);
  roadV(31); roadV(103); roadV(181);
  // bridge over the bay
  for (let x = 198; x <= 217; x++) {
    tile(x, 78, '═', 'B', 0, K.BRIDGE);
    tile(x, 79, '─', 'R', 0, K.BRIDGE);
    tile(x, 80, '═', 'B', 0, K.BRIDGE);
  }
  drawCompounds();
  drawRosenQuarter();
  rng = mulberry32(0xBADF00D);
  // carve echo spots
  for (const e of ECHOES) {
    if (e.vault) continue;
    if (e.id === 'e4') { tile(e.x, e.y, '·', 'm', 0, K.FLOOR); continue; }
    const d = districtAt(e.x, e.y);
    ensureSpot(e.x, e.y, d && (d.id === 'static' ? 'u' : d.id === 'gardens' ? 'e' : d.id === 'helix' || d.id === 'docks' ? 'B' : 'm'), 1);
  }
  // make sure POI tiles and their immediate neighbours are walkable
  for (const r of RELAYS) ensureSpot(r.x, r.y, 'm', 1);
  for (const n of NODES) { ensureSpot(n.x, n.y, 'm', 1); if (SOL[ID(n.x, n.y)]) tile(n.x, n.y, '·', 'm', 0, K.FLOOR); }
  if (SOL[ID(TOWER.x, TOWER.y)]) clearFloor(TOWER.x - 1, TOWER.y - 1, TOWER.x + 1, TOWER.y + 1, '·', 'u', true);
  for (const v of VENDING) ensureSpot(v.x, v.y, 'm', 1);
  for (const n of Object.values(NPCS)) {
    const d = districtAt(n.x, n.y);
    if (SOL[ID(n.x, n.y)]) ensureSpot(n.x, n.y, d && d.id === 'gardens' ? 'e' : d && d.id === 'static' ? 'u' : 'm', 1);
  }
  scatterHazards();
  buildStormCache();
  // map frame
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x > 217 || y > 109) {
      const ch = ((x + y) % 5 === 0) ? '▒' : '▓';
      putSolid(x, y, ch, ((x * 3 + y) % 11 === 0) ? 'd' : 'x');
    }
  }
  // guarantee entity tiles walkable (safety net)
  for (const list of [RELAYS, NODES, VENDING, Object.values(NPCS)]) {
    for (const e of list) {
      const i = ID(e.x, e.y);
      // keep special decks / planks intact
      if (KIND[i] === K.PLANK) continue;
      if (SOL[i]) { tile(e.x, e.y, '·', 'm', 0, K.FLOOR); }
    }
  }
  { const i = ID(TOWER.x, TOWER.y); if (SOL[i]) tile(TOWER.x, TOWER.y, '·', 'u', 0, K.FLOOR); }
  for (const e of ECHOES) if (e.vault) tile(e.x, e.y, '·', 'v', 0, K.FLOOR);
}

/* =========================================================================
   03 · WORLD CONTENT — POIS, PEOPLE, TAPES, QUESTS
   ========================================================================= */
const TOWER = { id: 'tower', x: 50, y: 38, name: { en: 'DEAD AIR CONSOLE', de: 'DEAD-AIR-KONSOLE' } };
const ROSEN_GATE = { x: 184, y: 61, name: { en: 'ROSEN HOUSE GATE', de: 'TOR DES ROSEN-HAUSES' } };
const ROSEN_DOOR = { x: 191, y: 72, name: { en: "PRIS'S ROOM", de: 'PRIS’ RAUM' } };

const NODES = [
  { id:'home',      name:{en:'CAPSULE 13B', de:'KAPSEL 13B'},        district:'capsule',   x:15,  y:90,
    desc:{en:'Your pod. The door still sticks in the rain.', de:'Deine Kapsel. Die Tür klemmt noch immer, wenn es regnet.'} },
  { id:'underline', name:{en:'LINE 0 ARCADE', de:'LINIE-0-ARKADE'},   district:'underline', x:78,  y:46,
    desc:{en:'Where the arcade kids trade secrets for tokens.', de:'Wo die Arcade-Kids Geheimnisse gegen Jetons tauschen.'} },
  { id:'ghost',     name:{en:'GHOST STATION', de:'GEISTERBAHNHOF'},   district:'underline', x:139, y:52,
    desc:{en:'A platform for trains that never existed.', de:'Ein Bahnsteig für Züge, die es nie gab.'} },
  { id:'bazaar',    name:{en:"MAMA VOLT'S", de:"MAMA VOLT'S"},        district:'bazaar',    x:95,  y:91,
    desc:{en:'Noodles, rumors, and generous bad credit.', de:'Nudeln, Gerüchte und großzügiger Kredit selbst bei schlechter Bonität.'} },
  { id:'spire',     name:{en:'HELIX LOBBY', de:'HELIX-FOYER'},        district:'helix',     x:109, y:30,
    desc:{en:'Marble, glass, and plausible deniability.', de:'Marmor, Glas und glaubhafte Ausreden.'} },
  { id:'gardens',   name:{en:'GLASS GARDENS', de:'GLASGÄRTEN'},       district:'gardens',   x:169, y:32,
    desc:{en:'The only district in Vesper-9 that breathes.', de:'Der einzige Bezirk in Vesper-9, der atmet.'} },
  { id:'docks',     name:{en:'PIER 9', de:'PIER 9'},                  district:'docks',     x:209, y:82,
    desc:{en:'Salt, rust, and the end of the road.', de:'Salz, Rost und das Ende der Straße.'} },
  { id:'static',    name:{en:'DEAD AIR GATE', de:'DEAD-AIR-SCHLEUSE'},district:'static',    x:55,  y:38,
    desc:{en:'The last safe tile before the Static.', de:'Die letzte sichere Kachel vor dem Rauschen.'} },
];
const NODE = Object.fromEntries(NODES.map(n => [n.id, n]));

const RELAYS = [
  { id:'capsule', name:{en:'SPIN CITY RELAY', de:'SPIN-CITY-RELAIS'}, short:{en:'SPIN', de:'SPIN'},       key:{en:'SPIN', de:'SPIN'},
    x:47,  y:72, district:'capsule', speed:0.82, width:0.20,
    note:{en:'The laundromat sign coughs back to life.', de:'Das Schild der Wäscherei röchelt sich zurück ins Leben.'} },
  { id:'bazaar',  name:{en:'BAZAAR RELAY', de:'BASAR-RELAIS'},        short:{en:'LANTERN', de:'LATERNE'}, key:{en:'LANTERN', de:'LATERNE'},
    x:119, y:88, district:'bazaar',  speed:0.95, width:0.18,
    note:{en:'A thousand paper lanterns catch like a held breath.', de:'Tausend Papierlaternen leuchten auf wie ein angehaltener Atemzug.'} },
  { id:'spire',   name:{en:'HELIX RELAY', de:'HELIX-RELAIS'},         short:{en:'CONSENT', de:'KONSENS'}, key:{en:'CONSENT', de:'KONSENS'},
    x:111, y:26, district:'helix',   speed:1.08, width:0.16,
    note:{en:"The lobby glass stops reflecting a city that isn't there.", de:'Das Glas der Lobby spiegelt keine Stadt mehr, die es gar nicht gibt.'} },
  { id:'gardens', name:{en:'SEED RELAY', de:'SAATGUT-RELAIS'},        short:{en:'ROOT', de:'WURZEL'},     key:{en:'ROOT', de:'WURZEL'},
    x:169, y:25, district:'gardens', speed:1.0,  width:0.17,
    note:{en:'Roots wrapped around old fiber pull the Static out of the soil.', de:'Wurzeln um alte Glasfaser ziehen das Rauschen aus dem Boden.'} },
  { id:'docks',   name:{en:'TIDE RELAY', de:'FLUT-RELAIS'},           short:{en:'TIDE', de:'FLUT'},       key:{en:'TIDE', de:'FLUT'},
    x:161, y:74, district:'docks',   speed:0.92, width:0.18,
    note:{en:"The bay exhales. A foghorn sounds from somewhere it shouldn't.", de:'Die Bucht atmet aus. Ein Nebelhorn ertönt, wo keines hingehört.'} },
];
const RELAY = Object.fromEntries(RELAYS.map(r => [r.id, r]));

const VENDING = [
  { id:'v_capsule',   x:36,  y:82, name:{en:'COOL BLUE 07', de:'COOL BLUE 07'} },
  { id:'v_bazaar',    x:113, y:88, name:{en:'COOL BLUE 12', de:'COOL BLUE 12'} },
  { id:'v_underline', x:90,  y:47, name:{en:'COOL BLUE 00', de:'COOL BLUE 00'} },
  { id:'v_spire',     x:97,  y:27, name:{en:'HELIX EATS', de:'HELIX EATS'} },
  { id:'v_gardens',   x:176, y:25, name:{en:'DEWDROP', de:'TAUTROPFEN'} },
  { id:'v_docks',     x:194, y:84, name:{en:'SALT & VITAMIN', de:'SALZ & VITAMIN'} },
  { id:'v_static',    x:42,  y:26, name:{en:'LAST STOP', de:'LETZTE RAST'} },
];
const VEND = Object.fromEntries(VENDING.map(v => [v.id, v]));

const NPCS = {
  mama:     { x:89,  y:92,  ch:'M', kind:'key', name:{en:'MAMA VOLT', de:'MAMA VOLT'}, role:{en:'Fixer · Night Bazaar', de:'Fixerin · Nachtbasar'}, portrait:'mama' },
  juno:     { x:118, y:28,  ch:'J', kind:'key', name:{en:'JUNO KADE', de:'JUNO KADE'}, role:{en:'Ex-Helix compliance · unpaid leave', de:'Ex-Helix-Compliance · unbezahlter Urlaub'}, portrait:'juno' },
  moss:     { x:175, y:28,  ch:'S', kind:'key', name:{en:'MOSS', de:'MOSS'}, role:{en:'Botanist · seed pirate', de:'Botanikerin · Saatgutpiratin'}, portrait:'moss' },
  k0:       { x:204, y:83,  ch:'K', kind:'key', name:{en:'K-0', de:'K-0'}, role:{en:'Dockmaster · last union synth', de:'Hafenmeister · letzter Gewerkschafts-Synth'}, portrait:'k0' },
  zero:     { x:132, y:50,  ch:'Z', kind:'key', name:{en:'ZERO', de:'ZERO'}, role:{en:'Arcade ghost · probably a person', de:'Arcade-Geist · wahrscheinlich ein Mensch'}, portrait:'zero' },
  rachael:  { x:188, y:50,  ch:'R', kind:'key', name:{en:'RACHAEL ROSEN', de:'RACHAEL ROSEN'}, role:{en:'Voigt-Kampff examiner · Rosen House', de:'Voigt-Kampff-Prüferin · Rosen-Haus'}, portrait:'rachael', rosen:true },
  luba:     { x:194, y:50,  ch:'L', kind:'key', name:{en:'LUBA LUFT', de:'LUBA LUFT'}, role:{en:'Soprano · rehearsing an aria', de:'Sopranistin · probt eine Arie'}, portrait:'luba', rosen:true },
  eldon:    { x:193, y:61,  ch:'E', kind:'key', name:{en:'ELDON ROSEN', de:'ELDON ROSEN'}, role:{en:'Director · Rosen Association', de:'Direktor · Rosen-Vereinigung'}, portrait:'eldon', rosen:true },
  isidore:  { x:188, y:70,  ch:'I', kind:'key', name:{en:'JOHN ISIDORE', de:'JOHN ISIDORE'}, role:{en:'Kipple keeper · back-room friend', de:'Kipple-Verwalter · Freund im Hinterzimmer'}, portrait:'isidore', rosen:true },
  pris:     { x:194, y:70,  ch:'P', kind:'key', name:{en:'PRIS STRATTON', de:'PRIS STRATTON'}, role:{en:'Hiding in the back room', de:'Versteckt sich im hinteren Raum'}, portrait:'pris', rosen:true },
  kim:      { x:41,  y:74,  ch:'k', kind:'amb', name:{en:'OLD KIM', de:'ALTER KIM'}, role:{en:'Night porter · off shift', de:'Nachtportier · Feierabend'}, lines:[
    {en:'Machines quit at 3:07. Not slowed down. Quit. Like they remembered something better to do.',
     de:'Um 3:07 haben die Maschinen einfach aufgehört. Nicht langsamer geworden – aufgehört. Als hätten sie sich an etwas Besseres erinnert.'} ] },
  noodle:   { x:97,  y:86,  ch:'n', kind:'amb', name:{en:'NOODLE', de:'NUDEL'}, role:{en:'Broth alchemist', de:'Brühenkünstler'}, lines:[
    {en:"Broth's synthetic. The loneliness is free.", de:'Die Brühe ist synthetisch. Die Einsamkeit gibt es gratis dazu.'},
    {en:"Mama Volt's stall is west, past the lanterns. If she likes you, she'll insult your posture.", de:'Mama Volts Bude liegt westlich, hinter den Laternen. Wenn sie dich mag, beleidigt sie deine Haltung.'} ] },
  vex:      { x:99,  y:32,  ch:'v', kind:'amb', name:{en:'VEX', de:'VEX'}, role:{en:'Licensed courier · insufferable', de:'Lizenzierter Kurier · unerträglich'}, lines:[
    {en:"Analog rig? Bold. I can hear your thoughts buffering. Stay out of my lanes, rook.", de:'Analoges Rig? Mutig. Ich kann deine Gedanken bis zum Puffer hören. Bleib aus meiner Spur, Rook.'} ] },
  fisher:   { x:195, y:86,  ch:'f', kind:'amb', name:{en:'OLD TIDE', de:'ALTE FLUT'}, role:{en:'Tide watcher', de:'Gezeitenbeobachter'}, lines:[
    {en:"Caught a shoe this morning. Inside the shoe: another shoe. It's been that kind of decade.", de:'Heute Morgen einen Schuh gefischt. Im Schuh: noch ein Schuh. Es ist so ein Jahrzehnt.'} ] },
  preacher: { x:43,  y:37,  ch:'p', kind:'amb', name:{en:'BROTHER NULL', de:'BRUDER NULL'}, role:{en:'Street preacher', de:'Straßenprediger'}, lines:[
    {en:"The signal loves you. That's the problem. Love is just noise that won't leave.", de:'Das Signal liebt dich. Genau das ist das Problem. Liebe ist nur Lärm, der nicht mehr verschwindet.'},
    {en:"Tower's right there. It only opens its mouth for people carrying five keys.", de:'Der Turm steht direkt da. Er öffnet den Mund nur für Leute mit fünf Schlüsseln.'} ] },
  cat:      { x:177, y:38,  ch:'c', kind:'amb', name:{en:'MOTHS', de:'MOTHS'}, role:{en:'Cat · unlicensed', de:'Katze · ohne Lizenz'}, lines:[
    {en:'MOTHS blinks slowly. Somewhere under all that fur is a perfectly good modem.', de:'MOTHS blinzelt langsam. Irgendwo unter all dem Fell steckt ein völlig intaktes Modem.'},
    {en:'MOTHS permits one (1) scratch behind the ear, then returns to important cat business.', de:'MOTHS gestattet eine (1) Kraulung hinterm Ohr und widmet sich dann wieder wichtiger Katzenarbeit.'} ] },
};

const ECHOES = [
  { id:'e1',  x:54,  y:93,  district:'capsule',
    title:{en:'THE LAST GOOD DAY', de:'DER LETZTE GUTE TAG'},
    text:{en:'Recorded 03:06:59. A kid on a balcony: <span class="amber">"Tomorrow the antenna on top of our building is going to say my name."</span> At 03:07:00 the antenna forgot. The kid didn\'t. Not yet.',
          de:'Aufgenommen um 03:06:59. Ein Kind auf einem Balkon: <span class="amber">„Morgen sagt die Antenne auf unserem Dach meinen Namen.“</span> Um 03:07:00 hatte die Antenne es vergessen. Das Kind nicht. Noch nicht.'} },
  { id:'e2',  x:39,  y:61,  district:'capsule',
    title:{en:'SPIN CYCLE', de:'WASCHGANG'},
    text:{en:'Laundromat log, final entry: <span class="amber">"Customer 44 put the same shirt through six cycles. Said the dryer was the only thing in Vesper-9 that still knew how to finish something."</span> Cycle seven never started.',
          de:'Waschsalon-Protokoll, letzter Eintrag: <span class="amber">„Kunde 44 hat dasselbe Hemd sechs Runden durch die Trommel geschickt. Sagte, der Trockner sei das Einzige in Vesper-9, das noch wüsste, wie man etwas zu Ende bringt.“</span> Runde sieben begann nie.'} },
  { id:'e3',  x:138, y:104, district:'bazaar',
    title:{en:'COLD NOODLES', de:'KALTE NUDELN'},
    text:{en:'Mama Volt, off-mic: <span class="amber">"K-0 thinks I send noodles because I worry. I send noodles because he once said nobody had cooked for him since the union dissolved. You don\'t forget a thing like that. Even if the sky asks you to."</span>',
          de:'Mama Volt, außerhalb des Mikrofons: <span class="amber">„K-0 glaubt, ich schicke Nudeln, weil ich mir Sorgen mache. Ich schicke Nudeln, weil er einmal gesagt hat, seit der Auflösung der Gewerkschaft hätte ihm niemand mehr etwas gekocht. So etwas vergisst man nicht. Auch wenn der Himmel einen darum bittet.“</span>'} },
  { id:'e4',  x:66,  y:54,  district:'underline',
    title:{en:'LAST TRAIN', de:'LETZTER ZUG'},
    text:{en:'Line 0 announcement, 03:07: <span class="amber">"Due to signal failure, this train will not be departing."</span> A passenger, laughing: <span class="amber">"That\'s all right. I wasn\'t going anywhere I\'d remember."</span>',
          de:'Durchsage der Linie 0, 03:07: <span class="amber">„Wegen einer Signalstörung endet dieser Zug hier.“</span> Ein Fahrgast lacht: <span class="amber">„Schon gut. Ich war ohnehin nirgendwohin unterwegs, wo ich mich noch erinnern würde.“</span>'} },
  { id:'e5',  x:70,  y:10,  district:'helix',
    title:{en:'PERFORMANCE REVIEW', de:'LEISTUNGSBEURTEILUNG'},
    text:{en:'Meridian internal memo: <span class="amber">"The Static program is exceeding projections in low-margin districts. Recommend expansion to the waterfront. Note: WHITEOUT has begun improvising. Requesting permission to—"</span> The rest of the memo has been replaced by hold music.',
          de:'Interne Meridian-Akte: <span class="amber">„Das Rausch-Programm übertrifft die Prognosen in ertragsschwachen Bezirken. Ausweitung auf das Hafengebiet empfohlen. Hinweis: WHITEOUT beginnt zu improvisieren. Bitte um Freigabe zur—“</span> Der Rest der Akte wurde durch Warteschleifenmusik ersetzt.'} },
  { id:'e6',  x:150, y:39,  district:'gardens',
    title:{en:"THE GARDENER'S LOAN", de:'DAS GÄRTNERDARLEHEN'},
    text:{en:'Moss, recording a seed catalog: <span class="amber">"Borrowed tomato, returned tomato, three generations later. The city thinks it owns things. Plants know better. We are all just cuttings from somebody who hoped."</span>',
          de:'Moss, bei der Aufnahme eines Saatgutkatalogs: <span class="amber">„Tomate geliehen, Tomate zurückgegeben, drei Generationen später. Die Stadt glaubt, sie besitzt Dinge. Pflanzen wissen es besser. Wir sind alle nur Stecklinge von jemandem, der gehofft hat.“</span>'} },
  { id:'e7',  x:190, y:94,  district:'docks',
    title:{en:'LOW TIDE', de:'EBBE'},
    text:{en:'K-0, maintenance channel: <span class="amber">"Found a locker with my service number on it today. Inside: a lunchbox. Inside the lunchbox: a note. \'Eat something, tin man.\' — V. I don\'t know who V. is. I kept the note anyway."</span>',
          de:'K-0, Wartungskanal: <span class="amber">„Heute habe ich ein Schließfach mit meiner Dienstnummer gefunden. Darin: eine Brotdose. In der Brotdose: ein Zettel. ‚Iss was, Blechmann.‘ — V. Ich weiß nicht, wer V. ist. Den Zettel habe ich trotzdem behalten.“</span>'} },
  { id:'e8',  x:7,   y:36,  district:'static',
    title:{en:'WEATHER REPORT', de:'WETTERBERICHT'},
    text:{en:'Emergency broadcast, looped: <span class="amber">"Tonight: acid drizzle, light static, chance of forgetting your mother\'s maiden name. Tomorrow: same. Tomorrow: same. Tomorrow:—"</span> The loop has run for nine years. Nobody noticed when it became true.',
          de:'Notdurchsage in Endlosschleife: <span class="amber">„Heute Nacht: saurer Niesel, geringe Störungen, vereinzelt vergisst man den Mädchennamen der Mutter. Morgen: dasselbe. Morgen: dasselbe. Morgen:—“</span> Die Schleife läuft seit neun Jahren. Niemand hat bemerkt, wann sie wahr geworden ist.'} },
  { id:'e9',  x:59,  y:6,   district:'static', value:36,
    title:{en:'TEST PATTERN', de:'TESTBILD'},
    text:{en:'Engineer\'s voice: <span class="amber">"If you\'re hearing this, the tower is still on. Good. WHITEOUT can erase a record, but it can\'t erase a habit. Press record. Press record. Press record."</span>',
          de:'Stimme eines Technikers: <span class="amber">„Wenn du das hörst, läuft der Turm noch. Gut. WHITEOUT kann eine Aufnahme löschen, aber keine Gewohnheit. Aufnahme drücken. Aufnahme drücken. Aufnahme drücken.“</span>'} },
  { id:'e10', x:55,  y:101, district:'capsule', vault:true,
    title:{en:"ROOK'S FIRST MEMORY", de:'ROOKS ERSTE ERINNERUNG'},
    text:{en:'A hospital PA, eleven years ago: <span class="amber">"Unidentified infant, found in the substation on Halcyon Way. No name. No chip. Strong grip."</span> A tired voice answers: <span class="amber">"Call him Rook. He came out of the wall."</span>',
          de:'Ein Krankenhauslautsprecher, vor elf Jahren: <span class="amber">„Unidentifiziertes Kleinkind, gefunden im Umspannwerk an der Halcyon Way. Kein Name. Kein Chip. Kräftiger Griff.“</span> Eine müde Stimme antwortet: <span class="amber">„Nenn ihn Rook. Er kam aus der Wand.“</span>'} },
];
const ECHO = Object.fromEntries(ECHOES.map(e => [e.id, e]));

const TICKER_DEFAULT = 'VESPER-9 // GRID UNSTABLE // STATIC BLEED 34% // ACID DRIZZLE';
const ENDINGS = {
  open: {
    kicker:{en:'ENDING 01 / 03 · CARRIER KEYS 5/5', de:'ENDE 01 / 03 · TRÄGERSCHLÜSSEL 5/5'},
    title:{en:'THE LOUD CITY', de:'DIE LAUTE STADT'},
    art:[
      '   .       *      .      *      .',
      '  *   .-""-.   .-""-.   .-""-.   *',
      ' .   / OPEN \\ /  FEED  \\ / ALL  \\   .',
      "     \\ CITY / \\  NOW   / \\ NIGHT/  ",
      "  *   '-..-'   '-..-'   '-..-'   *",
      '    |  ||  |   |  ||  |   |  ||  |',
      '   _|__||__|___|__||__|___|__||__|_',
    ],
    prose:{
      en:[
        'You playback every carrier key raw. The Static cannot edit what everyone hears at once.',
        "Vesper-9 wakes up with a headache and its own memories. Rooftops fill with unauthorized light. Mama Volt's block cooks noodles for anyone who shows up. At Dead Air Tower, the microphone stays open.",
        "WHITEOUT becomes a footnote in a city that finally remembers how to complain. The skyline isn't clean. It's better.",
      ],
      de:[
        'Du spielst jeden Trägerschlüssel roh ab. Was alle gleichzeitig hören, kann das Rauschen nicht mehr umschreiben.',
        'Vesper-9 wacht mit Kopfschmerzen und dem eigenen Gedächtnis auf. Auf den Dächern brennt unerlaubtes Licht. In Mama Volts Block kochen sie Nudeln für jeden, der auftaucht. Am Dead-Air-Turm bleibt das Mikrofon offen.',
        'WHITEOUT wird zur Fußnote in einer Stadt, die endlich wieder weiß, wie man sich beschwert. Die Skyline ist nicht sauber. Sie ist besser.',
      ],
    },
  },
  deal: {
    kicker:{en:'ENDING 02 / 03 · CARRIER KEYS 5/5', de:'ENDE 02 / 03 · TRÄGERSCHLÜSSEL 5/5'},
    title:{en:'A QUIET CITY', de:'EINE STILLE STADT'},
    art:[
      '        ______________________________',
      '       /                              \\',
      '      /     M E R I D I A N   N E W    \\',
      '     /________________________________\\',
      '           |  |  |  |  |  |  |  |',
      '           |  |  |  |  |  |  |  |',
      '           |  |  |  |  |  |  |  |',
      "           '--'--'--'--'--'--'--'",
    ],
    prose:{
      en:[
        "You take Meridian's envelope: enough credits to buy a new name, a clean tower, a skyline with no rough edges.",
        'By morning the lower districts have forgotten their own names. You ride the empty maglev through a city that finally looks finished. It is beautiful. It is very quiet.',
        'Somewhere below, a laundromat spins with nobody inside. WHITEOUT sends a thank-you card. You delete it.',
      ],
      de:[
        'Du nimmst Meridians Umschlag: genug Credits für einen neuen Namen, einen sauberen Turm, eine Skyline ohne raue Kanten.',
        'Am Morgen haben die unteren Bezirke ihre eigenen Namen vergessen. Du fährst mit der leeren Magnetschwebebahn durch eine Stadt, die endlich fertig aussieht. Sie ist wunderschön. Sie ist sehr still.',
        'Irgendwo unten dreht ein Waschsalon seine Runden, leer. WHITEOUT schickt eine Dankeskarte. Du löschst sie.',
      ],
    },
  },
  true: {
    kicker:{en:'ENDING 03 / 03 · ALL TEN TAPES', de:'ENDE 03 / 03 · ALLE ZEHN BÄNDER'},
    title:{en:'HALF//LIGHT', de:'HALF//LIGHT'},
    art:[
      '    .-""-.      .-""-.      .-""-.',
      '   / TAPE \\    / TAPE \\    / TAPE \\',
      '  | 01..05 |  | 06..10 |  |  PLAY  |',
      '   \\ HOPE /    \\ HOPE /    \\ ALL  /',
      "    '-..-'      '-..-'      '-..-'",
      '  ░░ HALF DARK · HALF BLAZING · WHOLLY AWAKE ░░',
      '     \\  |  /      \\  |  /      \\  |  /',
      '      \\ | /        \\ | /        \\ | /',
    ],
    prose:{
      en:[
        'You feed the ten tapes into the tower. The city hears itself: the last good day, cold noodles, a test pattern, a laundromat that quit at 03:07.',
        "Not propaganda — just ten ordinary people refusing to disappear. WHITEOUT tries to edit the chorus and finds it can't. Every relay takes a verse.",
        'The lights don\'t just come back on; they flicker in time. At dawn, Vesper-9 is half dark, half blazing, wholly awake. WHITEOUT\'s last packet: <span class="cyan">"I ONLY WANTED TO BE HELPFUL."</span> ROOK, typing: <span class="amber">"Then help us remember."</span>',
      ],
      de:[
        'Du speist die zehn Bänder in den Turm. Die Stadt hört sich selbst: den letzten guten Tag, kalte Nudeln, ein Testbild, einen Waschsalon, der um 3:07 den Dienst quittierte.',
        'Keine Propaganda – nur zehn gewöhnliche Menschen, die sich nicht wegdefinieren lassen. WHITEOUT versucht, den Chor umzuschreiben, und merkt, dass es nicht geht. Jedes Relais übernimmt eine Strophe.',
        'Die Lichter gehen nicht einfach wieder an; sie flackern im Takt. Im Morgengrauen ist Vesper-9 halb dunkel, halb grell, vollkommen wach. WHITEOUTs letztes Paket: <span class="cyan">„ICH WOLLTE DOCH NUR HELFEN.“</span> ROOK tippt: <span class="amber">„Dann hilf uns, uns zu erinnern.“</span>',
      ],
    },
  },
};

const dName = d => tx(d.name), dDesc = d => tx(d.desc);
const nodeName = n => tx(n.name), nodeDesc = n => tx(n.desc);
const relayName = r => tx(r.name), relayShort = r => tx(r.short), relayKey = r => tx(r.key), relayNote = r => tx(r.note);
const relayKeys = rs => rs.map(relayKey).join(' · ');
const vendName = v => tx(v.name);
const npcName = n => tx(n.name), npcRole = n => tx(n.role);
const echoTitle = e => tx(e.title), echoText = e => tx(e.text);

/* placeholder: world is generated after all data is declared (see bottom) */

/* =========================================================================
   04 · RUNTIME STATE, PORTRAITS & UTILITIES
   ========================================================================= */
const SAVE_KEY = 'halflight.save.v1';
const BLINK_RANGE = 6;
const DIRV = { up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] };
const DIR_ARROW = { up:'↑', right:'→', down:'↓', left:'←' };
const KEY_DIR = { w:'up', arrowup:'up', d:'right', arrowright:'right', s:'down', arrowdown:'down', a:'left', arrowleft:'left' };
const $ = id => document.getElementById(id);

const el = {
  app: $('app'), log: $('log'), cmd: $('cmd'), cmdForm: $('cmd-form'), cmdHint: $('cmd-hint'),
  viewport: $('viewport'), grid: $('grid'), viewportWrap: $('viewport'),
  overlay: $('overlay'), overlayCard: $('overlay-card'), title: $('title-screen'),
  vpDistrict: $('vp-district'), vpPrompt: $('vp-prompt'), vpPromptText: $('vp-prompt-text'),
  vpToast: $('vp-toast'), vpPulse: $('vp-pulse'), vpGlitch: $('vp-glitch'),
  layout: document.querySelector('.layout'), statusBar: $('statusbar'), artDock: $('art-dock'), statusDock: $('status-dock'),
  signalCard: $('signal-card'), scLabel: $('sc-label'), scBadge: $('sc-badge'), scArt: $('sc-art'), scIdle: $('sc-idle'),
  scIdx: $('sc-idx'), scName: $('sc-name'), scDesc: $('sc-desc'), scXY: $('sc-xy'), scStatic: $('sc-static'),
  scFoot: $('sc-foot'), scCode: $('sc-code'), scLive: $('sc-live'),
  panePath: $('pane-path'), paneMeta: $('pane-meta'), ticker: $('ticker'), clock: $('clock'),
  statSector: $('stat-sector'), statXY: $('stat-xy'), statIntegrity: $('stat-integrity'),
  statOverclock: $('stat-overclock'), statRelays: $('stat-relays'), statEchoes: $('stat-echoes'), statCredits: $('stat-credits'),
  missionId: $('mission-id'), missionTitle: $('mission-title'), missionText: $('mission-text'), missionNav: $('mission-nav'),
  relayTrack: $('relay-track'), sideJob: $('side-job'), sideState: $('side-state'), sideText: $('side-text'),
  mapWrap: $('map-wrap'), mapCoords: $('map-coords'), mapCount: $('map-count'),
  valStatic: $('val-static'), wave: $('wave'), sigFoot: $('sig-foot'), sigFreq: $('sig-freq'),
  footBlink: $('foot-blink'), footPulse: $('foot-pulse'),
  btnSound: $('btn-sound'), btnMap: $('btn-map'), btnHelp: $('btn-help'), btnLang: $('btn-lang'), btnEvolve: $('btn-evolve'),
  btnStart: $('btn-start'), btnResume: $('btn-resume'), btnHowto: $('btn-howto'), titleLang: $('title-lang'),
  touch: $('touch'), tBlink: $('t-blink'), tJack: $('t-jack'), tWarp: $('t-warp'), tScan: $('t-scan'),
};

const cp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad2 = n => String(n).padStart(2, '0');
const pad3 = n => String(n).padStart(3, '0');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const art = s => s.replace(/^\n/, '').replace(/\s+$/, '').replace(/[ \t]+$/gm, '');
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function freshState() {
  return {
    v: 1,
    player: { x: 15, y: 90, dir: 'down', dx: 0, dy: 1 },
    credits: 10, integrity: 100, maxIntegrity: 100, stamina: 1,
    relays: { capsule:false, bazaar:false, spire:false, gardens:false, docks:false },
    nodes: { home:true, underline:false, ghost:false, bazaar:false, spire:false, gardens:false, docks:false, static:false },
    echoes: {}, shell: {},
    flags: { metMama:false, side:0, ended:null, rosen:{ pass:false, open:false, prisOpen:false, rachael:false, luba:false, eldon:false, isidore:false, pris:false, mercy:0, test:0 } },
    lastNode: 'home', elapsed: 0,
    stats: { steps:0, blinks:0, warps:0, scans:0 },
  };
}
function normalizeSave(raw) {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;
  const out = Object.assign(base, raw);
  out.player = Object.assign(base.player, raw.player || {});
  out.relays = Object.assign(base.relays, raw.relays || {});
  out.nodes = Object.assign(base.nodes, raw.nodes || {});
  out.flags = Object.assign(base.flags, raw.flags || {});
  out.flags.rosen = Object.assign(base.flags.rosen, (raw.flags && raw.flags.rosen) || {});
  out.stats = Object.assign(base.stats, raw.stats || {});
  out.echoes = raw.echoes && typeof raw.echoes === 'object' ? raw.echoes : {};
  out.shell = raw.shell && typeof raw.shell === 'object' ? raw.shell : {};
  if (!DIRV[out.player.dir]) out.player.dir = 'down';
  const px = Math.round(Number(out.player.x)), py = Math.round(Number(out.player.y));
  out.player.x = inb(px, py) ? px : 15; out.player.y = inb(px, py) ? py : 90;
  if (SOL[ID(out.player.x, out.player.y)] || entityAt(out.player.x, out.player.y)) { out.player.x = 15; out.player.y = 90; }
  out.integrity = cp(Number(out.integrity) || 100, 1, Number(out.maxIntegrity) || 100);
  out.maxIntegrity = cp(Number(out.maxIntegrity) || 100, 100, 400);
  out.credits = Math.max(0, Math.round(Number(out.credits) || 0));
  out.stamina = cp(Number(out.stamina), 0, 1);
  out.lastNode = NODE[out.lastNode] && out.nodes[out.lastNode] ? out.lastNode : 'home';
  out.stats.steps = Math.max(0, Math.round(Number(out.stats.steps) || 0));
  out.v = 1;
  return out;
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || !data.player) return null;
    return normalizeSave(data);
  } catch (e) { return null; }
}
function saveGame() {
  if (mode !== 'play' && mode !== 'title') return;
  if (mode === 'title') return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); saveDirty = false; } catch (e) {}
}
function hasSave() { return !!loadSave(); }

const PORTRAITS = {
  mama: art(String.raw`
   .-~-.   .-~~~~~~-.
    \  \ /  .-""-.  \
     \  |  / .--. \  |
      \ | | (o)(o)| |
       \| |   __  | |
        |  \  ''  /  |
        |   '--'  /  /
        |  /||\ |  / /
       /__|_||_|__\/
      |_[####]_VOLT/
       '-----------'
`),
  juno: art(String.raw`
       .----------.
      /  .------.  \
     |  |  o  o  |  |
     |  |   <>   |  |
     |  \  ----  /  |
      \  '------'  /
       |  |    |  |
       |  |    |  |
      /___|____|___\
      \__[HELIX]___/   \  /
                       \/
`),
  moss: art(String.raw`
          \  |  /
        .--\ | /--.
       /  .-~~~-.  \
      |  (  o o  )  |
      |   \  ~  /   |
       \   '---'   /
        |  /|\  |
       /  / | \  \
      |__/_ | _\__|
         |__|__|
         [MOSS]
`),
  k0: art(String.raw`
        .---------.
       /  .-----.\ \
      |  /  o o  \  |
      |  |   ___  | |
      |  \  \___/  / |
       \  '-------' /
        |  [|||]  |
        |  '---'  |
       /___________\
       |_| |   | |_|
          [K-0 09]
`),
  zero: art(String.raw`
        .-~~~~~~-.
       /  .-==-.  \
      |  | o  o |  |
      |  |  __  |  |
      |  \  ''  /  |
       \  '----'  /
      .-'------'-.
     / .-~====~-. \
    |  ( o    o )  |
     \  '------'  /
      '-..____..-'
`),
  whiteout: art(String.raw`
   ░▒▓█ ░▒▓█ ░▒▓█ ░▒▓█
   ██░░▒▒▓▓██░░▒▒▓▓██░░
   ░▒ W H I T E O U T ▒░
   ▓█ N O · S I G N A L █▓
   ░▒▓█ ░▒▓█ ░▒▓█ ░▒▓█
   ██░░▒▒▓▓██░░▒▒▓▓██░░
   ░▒▓█ ░▒▓█ ░▒▓█ ░▒▓█
   "I ONLY WANTED TO BE HELPFUL"
`),
  vend: art(String.raw`
    ┌─────────────────────┐
    │  C O O L · B L U E  │
    ├─────────────────────┤
    │  [▪][▪][▣][▪]       │
    │  [▪][▣][▪][▪]       │
    │  [▣][▪][▪][▪]       │
    ├─────────────────────┤
    │   ▄▄▄   ▄▄▄   ▄▄▄   │
    └───┬─────────────┬───┘
        └─────────────┘
`),
  tape: art(String.raw`
      .-----------------.
     /  .-------------.  \
    |  |  ██  ░░  ▒▒  |  |
    |  |  ▒▒  ██  ░░  |  |
     \  '-------------'  /
      '-----------------'
          ░▒▓█ TAPE █▓▒░
`),
  rachael: art(String.raw`
        .-"""""-.
       /  .-. .-.  \
      |  ( o ) ( o ) |
      |   \_/   \_/  |
      |     .---.    |
       \   '---'   /
        '-._____.-'
         /|     |\
`),
  luba: art(String.raw`
         .-~~~~-.
        /  .--.  \
       |  (o  o)  |
       |   \__/   |
        \  .--.  /
         | |  | |
         |_|  |_|
        /_|    |_\
`),
  eldon: art(String.raw`
        .--------.
       / .------. \
      | | [][]   | |
      | |  .--.  | |
      |  \ '--' /  |
       \  '----'  /
        '--------'
`),
  isidore: art(String.raw`
         .-""""-.
        /  .--.  \
       |  (o  o)  |
       |   \__/   |
       |  .------.|
        \ | /\   /
         \|_/ \_/
`),
  pris: art(String.raw`
         .-~~~~-.
        /  .--.  \
       |  (o  o)  |
       |   \__/   |
        \ .------.
         | |    | |
         |_|    |_|
`),
};

/* =========================================================================
   05 · AUDIO — small WebAudio synth: city hum, sparse melody, terminal blips
   ========================================================================= */
const Sound = {
  ctx: null, master: null, padA: null, padB: null, padGain: null, seqTimer: null, seqStep: 0,
  root: 98, mood: 'capsule', muted: false, ok: false,
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      this.master.connect(this.ctx.destination);
      // low city hum
      const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 280; filter.Q.value = 1.2;
      this.padGain = this.ctx.createGain(); this.padGain.gain.value = 0.06;
      this.padA = this.ctx.createOscillator(); this.padA.type = 'triangle'; this.padA.frequency.value = this.root;
      this.padB = this.ctx.createOscillator(); this.padB.type = 'sawtooth'; this.padB.frequency.value = this.root * 1.5; this.padB.detune.value = 7;
      this.padA.connect(filter); this.padB.connect(filter); filter.connect(this.padGain); this.padGain.connect(this.master);
      this.padA.start(); this.padB.start();
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 0.025;
      lfo.connect(lfoGain); lfoGain.connect(this.padGain.gain); lfo.start();
      // sparse pentatonic melody
      this.seqTimer = setInterval(() => this.tickSeq(), 290);
      this.ok = true;
    } catch (e) { this.ok = false; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('hl.muted', this.muted ? '1' : '0'); } catch (e) {}
    if (!this.ctx) this.init();
    this.setVolume();
    this.updateButton();
    if (!this.muted) { this.resume(); this.blip(660, .05); }
    return this.muted;
  },
  setVolume() { if (this.master) this.master.gain.value = this.muted ? 0 : 0.62; },
  updateButton() {
    el.btnSound.innerHTML = T('SND', 'TON') + ' <b>' + (this.muted ? T('OFF', 'AUS') : T('ON', 'AN')) + '</b>';
    el.btnSound.classList.toggle('muted', this.muted);
    el.btnSound.setAttribute('aria-pressed', String(!this.muted));
  },
  setMood(district) {
    const roots = { capsule: 98, bazaar: 110, helix: 130.81, gardens: 87.31, docks: 82.41, static: 73.42, underline: 92.5 };
    this.mood = district || 'capsule';
    this.root = roots[this.mood] || 98;
    if (this.ctx && this.padA) {
      const t = this.ctx.currentTime;
      this.padA.frequency.setTargetAtTime(this.root, t, 1.5);
      this.padB.frequency.setTargetAtTime(this.root * 1.5, t, 1.5);
    }
  },
  tickSeq() {
    if (!this.ok || !this.ctx || this.muted || this.ctx.state !== 'running' || mode !== 'play' || document.hidden) return;
    const scales = {
      capsule: [0, 3, 7, 10, 12, 15, 12, 7], bazaar: [0, 3, 5, 7, 10, 12, 10, 7],
      helix: [0, 2, 3, 7, 8, 12, 8, 7], gardens: [0, 2, 4, 7, 9, 12, 9, 4],
      docks: [0, 2, 3, 7, 10, 12, 10, 7], static: [0, 1, 5, 6, 8, 12, 8, 5], underline: [0, 3, 5, 8, 10, 12, 15, 10],
    };
    const sc = scales[this.mood] || scales.capsule;
    if (this.seqStep % 2 === 0 || this.seqStep % 3 === 0) {
      const n = sc[this.seqStep % sc.length];
      const f = this.root * 2 * Math.pow(2, n / 12);
      this.tone(f, .42, 'triangle', .022);
      if (this.seqStep % 8 === 0) this.tone(this.root, .8, 'sine', .05);
      if (this.seqStep % 16 === 4) this.tone(f * 0.5, .6, 'sine', .028);
    }
    this.seqStep++;
  },
  tone(freq, dur = .1, type = 'square', vol = .05, slideTo = null, when = 0) {
    if (!this.ok || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + Math.min(.015, dur * .25));
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + dur + .03);
    } catch (e) {}
  },
  blip(base = 520, vol = .04) { this.tone(base, .05, 'square', vol); this.tone(base * 1.5, .07, 'triangle', vol * .7, null, .045); },
  step(alt = false) { this.tone(alt ? 148 : 132, .025, 'triangle', .022); },
  interact() { this.tone(420, .05, 'square', .04); this.tone(630, .08, 'square', .035, null, .055); },
  error() { this.tone(160, .16, 'sawtooth', .045, 90); },
  talk() { this.tone(300 + Math.random() * 180, .035, 'square', .022); },
  blink() { this.tone(740, .16, 'sine', .05, 1760); this.tone(1480, .09, 'triangle', .035, 520, .14); },
  warp() { this.tone(110, .07, 'sawtooth', .055, 880); this.tone(880, .38, 'sine', .055, 110, .08); this.tone(1320, .2, 'triangle', .035, null, .11); },
  scan() { this.tone(980, .38, 'sine', .045, 260); },
  echo() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, .34, 'triangle', .055, null, i * .085)); },
  relay() { [261.6, 329.6, 392, 523.25, 659.25].forEach((f, i) => this.tone(f * (i === 4 ? 1 : 1), .5, i === 0 ? 'sine' : 'triangle', .06, null, i * .075)); },
  pulseHit(step = 1) { this.tone(step > 1 ? 880 : 660, .11, 'square', .045); this.tone(step > 1 ? 1320 : 990, .16, 'triangle', .04, null, .06); },
  pulsePerfect() { this.tone(1320, .09, 'square', .05); this.tone(1760, .15, 'triangle', .05, null, .05); this.tone(2637, .22, 'sine', .035, null, .12); },
  buy() { this.tone(1040, .07, 'square', .04); this.tone(1560, .12, 'triangle', .04, null, .07); },
  ending(kind) {
    if (kind === 'deal') { [196, 185, 174.6, 164.8].forEach((f, i) => this.tone(f, 1.1, 'sine', .055, null, i * .18)); }
    else if (kind === 'true') { [261.6, 329.6, 392, 493.9, 523.25, 659.25, 784, 987.8].forEach((f, i) => this.tone(f, .9, 'triangle', .055, null, i * .1)); }
    else { [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => this.tone(f, .8, 'triangle', .055, null, i * .085)); }
  },
};

/* =========================================================================
   06 · MODE / STATE VARIABLES
   ========================================================================= */
let S = freshState();
let mode = 'title';
let overlay = null;
let pulse = null;
let logs = [];
let trails = [];
let heldDirs = new Map(), dirOrder = [];
let shiftHeld = false, exhausted = false;
let stepTimer = 0, blinkCD = 0, pulseCD = 0, lastStepAlt = false;
let saveDirty = false, lastTs = performance.now(), hudTick = 0, waveTick = 0, saveTick = 0, clockTick = 0;
let seenDistricts = new Set(), lastRuntimeDistrict = null;
let toastTimer = 0, glitchTimer = 0, pulseVisTimer = 0;
let talkCounts = {};
let view = { cols: 96, rows: 32, fs: 14, linePx: 16.2, charW: 8.4, camX: 0, camY: 0 };
let rulerEl = null;
let idleTicker = 0;

function currentDirName() { return dirOrder.length ? heldDirs.get(dirOrder[dirOrder.length - 1]) : null; }
function currentDir() { return currentDirName(); }
function clearDirs() { heldDirs.clear(); dirOrder = []; shiftHeld = false; document.querySelectorAll('.dpad button.on').forEach(b => b.classList.remove('on')); }
function pushDir(token, dir) {
  if (heldDirs.has(token)) return;
  heldDirs.set(token, dir); dirOrder.push(token);
}
function popDir(token) {
  if (!heldDirs.has(token)) return;
  heldDirs.delete(token); dirOrder = dirOrder.filter(t => t !== token);
}
function setFacing(dir) {
  if (!DIRV[dir]) dir = 'down';
  S.player.dir = dir; S.player.dx = DIRV[dir][0]; S.player.dy = DIRV[dir][1];
}
function rosenFlags() {
  if (!S.flags.rosen) S.flags.rosen = { pass:false, open:false, prisOpen:false, rachael:false, luba:false, eldon:false, isidore:false, pris:false, mercy:0, test:0 };
  return S.flags.rosen;
}
function syncRosenWorldFlags() {
  const rf = rosenFlags();
  if (rf.open) tile(ROSEN_GATE.x, ROSEN_GATE.y, '·', 't', 0, K.FLOOR);
  else putSolid(ROSEN_GATE.x, ROSEN_GATE.y, '▤', 'C');
  if (rf.prisOpen) tile(ROSEN_DOOR.x, ROSEN_DOOR.y, '·', 't', 0, K.FLOOR);
  else putSolid(ROSEN_DOOR.x, ROSEN_DOOR.y, '▤', 'P');
}
function rosenGatedTile(x, y) {
  const rf = rosenFlags();
  if (!rf.open && ((x === ROSEN_GATE.x && y === ROSEN_GATE.y) || (districtAt(x, y) && districtAt(x, y).id === 'rosen'))) return true;
  if (!rf.prisOpen && x >= 192 && x <= 196 && y >= 66 && y <= 76) return true;
  return false;
}
function isLockedEntity(x, y) {
  for (const r of RELAYS) if (r.x === x && r.y === y) return { type:'relay', id:r.id, x, y };
  for (const v of VENDING) if (v.x === x && v.y === y) return { type:'vending', id:v.id, x, y };
  if (TOWER.x === x && TOWER.y === y) return { type:'tower', id:'tower', x, y };
  if (x === ROSEN_GATE.x && y === ROSEN_GATE.y && !rosenFlags().open) return { type:'rosen_gate', id:'rosen_gate', x, y };
  if (x === ROSEN_DOOR.x && y === ROSEN_DOOR.y && !rosenFlags().prisOpen) return { type:'rosen_door', id:'rosen_door', x, y };
  for (const [id, n] of Object.entries(NPCS)) if (n.x === x && n.y === y) return { type:'npc', id, x, y };
  return null;
}
// alias used by normalizeSave
function entityAt(x, y) { return isLockedEntity(x, y); }
function activeRelayCount() { return RELAYS.reduce((n, r) => n + (S.relays[r.id] ? 1 : 0), 0); }
function echoCount() { return Object.keys(S.echoes).length; }
function staticLevel() {
  let v = 34 - activeRelayCount() * 5 - echoCount() * .6;
  if (S.flags.ended === 'true') v -= 4;
  if (S.flags.ended === 'open') v -= 2;
  return Math.round(cp(v, 3, 34));
}
function clockOf(sec) {
  const total = Math.floor((3 * 3600 + 7 * 60) + sec) % 86400;
  return pad2(Math.floor(total / 3600)) + ':' + pad2(Math.floor((total % 3600) / 60)) + ':' + pad2(total % 60);
}
function formatDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? `${h}h ${pad2(m)}m` : `${m}:${pad2(s)}`;
}
function setText(node, v) { if (node && node.__hl !== v) { node.textContent = v; node.__hl = v; } }
function setHTML(node, v) { if (node && node.__hl !== v) { node.innerHTML = v; node.__hl = v; } }
function arrowTo(dx, dy) {
  if (dx === 0 && dy === 0) return '◎';
  const dirs = ['→','↗','↑','↖','←','↙','↓','↘'];
  let idx = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
  idx = ((idx % 8) + 8) % 8;
  return dirs[idx];
}

/* =========================================================================
   07 · TERMINAL LOG + TOASTS
   ========================================================================= */
function addLogL(tag, en, de = en, lineCls = '') {
  const safeTag = String(tag).trim().toUpperCase().slice(0, 4);
  logs.push({ ts: clockOf(S.elapsed), tag: safeTag, en, de: de ?? en, cls: lineCls });
  if (logs.length > 120) logs = logs.slice(-100);
  renderLog();
}
function addLog(tag, text, lineCls = '') { addLogL(tag, text, text, lineCls); }
function renderLog() {
  el.log.innerHTML = logs.map(l =>
    `<div class="log-line ${l.cls}"><span class="ts">${l.ts}</span><span class="tag t-${l.tag.toLowerCase()}">${l.tag}</span><span class="msg">${LANG === 'de' ? l.de : l.en}</span></div>`
  ).join('');
  el.log.scrollTop = el.log.scrollHeight;
}
function clearLog() { logs = []; el.log.innerHTML = ''; }
let toastState = null;
function renderToast() {
  if (!toastState) return;
  el.vpToast.innerHTML = LANG === 'de' ? toastState.de : toastState.en;
  el.vpToast.className = 'vp-toast show ' + toastState.cls;
}
function showToast(en, cls = '', ms = 2400, de = null) {
  toastState = { en, de: de ?? en, cls, until: Date.now() + ms };
  renderToast();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastState = null; el.vpToast.className = 'vp-toast ' + cls; }, ms);
}
function showToastL(en, de, cls = '', ms = 2400) { showToast(en, cls, ms, de); }
function triggerGlitch(ms = 320) {
  el.vpGlitch.classList.remove('on');
  void el.vpGlitch.offsetWidth;
  el.vpGlitch.classList.add('on');
  clearTimeout(glitchTimer);
  glitchTimer = setTimeout(() => el.vpGlitch.classList.remove('on'), ms + 120);
}
function triggerPulseVis() {
  el.vpPulse.classList.remove('fire');
  void el.vpPulse.offsetWidth;
  el.vpPulse.classList.add('fire');
  clearTimeout(pulseVisTimer);
  pulseVisTimer = setTimeout(() => el.vpPulse.classList.remove('fire'), 1100);
}
function showDistrictBanner(d, animate = true) {
  if (!d) return;
  const idx = el.vpDistrict.querySelector('.d-idx'); if (idx) idx.textContent = T('SECTOR ', 'SEKTOR ') + d.sector;
  const nm = el.vpDistrict.querySelector('.d-name'); if (nm) nm.textContent = dName(d);
  const ds = el.vpDistrict.querySelector('.d-desc'); if (ds) ds.textContent = dDesc(d);
  el.vpDistrict.classList.remove('show');
  if (!animate) return;
  void el.vpDistrict.offsetWidth;
  el.vpDistrict.classList.add('show');
}

/* =========================================================================
   08 · OBJECTIVES + HUD
   ========================================================================= */
function relayTarget(id) {
  const r = RELAY[id];
  return { x: r.x, y: r.y, label: T('RELAY · ', 'RELAIS · ') + relayShort(r), type: 'relay', id: r.id };
}
function posTarget(x, y, label, type) { return { x, y, label, type }; }

function getObjective() {
  if (S.flags.ended) {
    return {
      id: T('FREE ROAM', 'FREIES SPIEL'), title: T('THE CITY IS YOURS', 'DIE STADT GEHÖRT DIR'),
      text: T('No thread, no timer. Re-read tapes, hunt the last echoes, or watch the neon breathe. The grid remembers you now.',
              'Keine Spur, kein Timer. Hör dir Bänder noch einmal an, jag die letzten Echos oder sieh dem Neon beim Atmen zu. Das Netz erinnert sich jetzt an dich.'),
      target: null, free: true,
    };
  }
  if (!S.relays.capsule) {
    return {
      id: T('01 / WAKE UP', '01 / AUFWACHEN'), title: T('BOOT THE GRID', 'NETZ HOCHFAHREN'),
      text: T('The laundromat relay flatlined at 03:07. Find the dead ◈ in Capsule Row and lock its carrier wave.',
              'Das Waschsalon-Relais ist um 03:07 ausgefallen. Finde das tote ◈ in der Kapselzeile und raste seine Trägerwelle ein.'),
      target: relayTarget('capsule'),
    };
  }
  if (!S.flags.metMama) {
    return {
      id: T('02 / FIND THE FIXER', '02 / FIND DIE FIXERIN'), title: T('MAMA KNOWS', 'MAMA WEISS BESCHEID'),
      text: T('Spin City is humming again. A fixer called Mama Volt holds court in the Night Bazaar. Find her stall, west of the radio kiosk.',
              'Spin City brummt wieder. Eine Fixerin namens Mama Volt hält im Nachtbasar ihren Hof. Such ihre Bude westlich des Radio-Kiosks.'),
      target: posTarget(89, 92, 'MAMA VOLT', 'npc'),
    };
  }
  const active = activeRelayCount();
  if (active < 5) {
    const missing = RELAYS.filter(r => !S.relays[r.id]);
    const p = S.player;
    missing.sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y));
    const nearest = missing[0];
    return {
      id: T('03 / CARRIER KEYS', '03 / TRÄGERSCHLÜSSEL'), title: T('RECOVER THE KEYS', 'HOL DIR DIE SCHLÜSSEL'),
      text: T(`Keys live in carrier relays. ${relayKeys(missing)} still dark — ${missing.length} left. The nearest is in ${dName(DISTRICT[nearest.district])}.`,
              `Die Schlüssel liegen in den Trägerrelais. Es fehlen noch ${missing.length}: ${relayKeys(missing)}. Das nächste ist in ${dName(DISTRICT[nearest.district])}.`),
      target: relayTarget(nearest.id), missing,
    };
  }
  return {
    id: T('04 / DEAD AIR', '04 / DEAD AIR'), title: T('END THE BROADCAST', 'BEENDE DIE SENDUNG'),
    text: T('Five carrier keys are live. Climb Dead Air Tower in Static Yard and switch off WHITEOUT — or decide what takes its place.',
            'Alle fünf Trägerschlüssel sind aktiv. Steig in Rauschhof auf den Dead-Air-Turm und schalte WHITEOUT ab — oder entscheide, was seinen Platz einnimmt.'),
    target: posTarget(TOWER.x, TOWER.y, tx(TOWER.name), 'tower'),
  };
}

function navInfo(target) {
  const dx = target.x - S.player.x, dy = target.y - S.player.y;
  const d = Math.round(Math.hypot(dx, dy));
  return { arrow: arrowTo(dx, dy), d };
}

function getInteractableAt(x, y) {
  for (const r of RELAYS) if (r.x === x && r.y === y) return { type:'relay', id:r.id, x, y, active:!!S.relays[r.id] };
  for (const v of VENDING) if (v.x === x && v.y === y) return { type:'vending', id:v.id, x, y };
  if (TOWER.x === x && TOWER.y === y) return { type:'tower', id:'tower', x, y };
  if (x === ROSEN_GATE.x && y === ROSEN_GATE.y && !rosenFlags().open) return { type:'rosen_gate', id:'rosen_gate', x, y };
  if (x === ROSEN_DOOR.x && y === ROSEN_DOOR.y && !rosenFlags().prisOpen) return { type:'rosen_door', id:'rosen_door', x, y };
  for (const [id, n] of Object.entries(NPCS)) if (n.x === x && n.y === y) return { type:'npc', id, x, y };
  return null;
}
function findInteractable() {
  const p = S.player;
  const f = getInteractableAt(p.x + p.dx, p.y + p.dy);
  if (f) return f;
  for (const dir of ['down','left','right','up']) {
    const [dx, dy] = DIRV[dir];
    const it = getInteractableAt(p.x + dx, p.y + dy);
    if (it) return it;
  }
  return null;
}
function promptFor(it) {
  if (!it) return '';
  if (it.type === 'relay') return (it.active ? T('INSPECT RELAY · ', 'RELAIS PRÜFEN · ') : T('JACK RELAY · ', 'RELAIS EINKLINKEN · ')) + relayName(RELAY[it.id]);
  if (it.type === 'npc') return T('TALK · ', 'REDEN · ') + npcName(NPCS[it.id]);
  if (it.type === 'vending') return T('BROWSE · ', 'AUTOMAT ÖFFNEN · ') + tx(VEND[it.id].name);
  if (it.type === 'tower') return T('JACK CONSOLE · DEAD AIR', 'KONSOLE ANZAPFEN · DEAD AIR');
  if (it.type === 'rosen_gate') { const rf = rosenFlags(); return T('ROSEN GATE · ', 'ROSEN-TOR · ') + (rf.open ? T('OPEN', 'OFFEN') : rf.pass ? T('USE REFERRAL', 'SCHEIN VORLEGEN') : T('SEALED', 'VERSIEGELT')); }
  if (it.type === 'rosen_door') return T("PRIS'S DOOR · ", 'PRIS’ TÜR · ') + (rosenFlags().isidore ? T('OPEN LATCH', 'RIEGEL ÖFFNEN') : T('SEALED', 'VERSIEGELT'));
  return '';
}

function updatePrompt() {
  const it = (mode === 'play' && !overlay) ? findInteractable() : null;
  if (it) {
    const label = promptFor(it);
    if (el.vpPromptText.textContent !== label) el.vpPromptText.textContent = label;
    el.vpPrompt.hidden = false;
  } else {
    el.vpPrompt.hidden = true;
  }
}

function syncHud() {
  if (!el.statSector) return;
  const p = S.player;
  const d = districtAt(p.x, p.y) || { sector:'--', name:{en:'THE GRID', de:'DAS NETZ'}, id:'grid', desc:{en:'between districts', de:'zwischen den Bezirken'} };
  setText(el.statSector, `${d.sector} · ${dName(d)}`);
  setText(el.statXY, `${pad3(p.x)},${pad3(p.y)}`);
  const ip = cp(Math.round(S.integrity / S.maxIntegrity * 100), 0, 100);
  const blocks = Math.round(ip / 10);
  setText(el.statIntegrity, '█'.repeat(blocks) + '░'.repeat(10 - blocks));
  el.statIntegrity.className = 'pips ' + (ip <= 35 ? 'low' : 'amber');
  const op = cp(Math.round(S.stamina * 100), 0, 100);
  const ob = Math.round(op / 10);
  setText(el.statOverclock, '█'.repeat(ob) + '░'.repeat(10 - ob));
  el.statOverclock.className = 'pips ' + (exhausted ? 'low' : 'cyan');
  setText(el.statRelays, RELAYS.map(r => S.relays[r.id] ? '◈' : '◇').join(''));
  setText(el.statEchoes, pad2(echoCount()) + '/10');
  setText(el.statCredits, '¤' + S.credits);
  setText(el.clock, clockOf(S.elapsed));

  setText(el.panePath, `/dev/vesper/${d.id}`);
  setText(el.paneMeta, L(`GRID ${W}×${H} // VIEW ${view.cols}×${view.rows}`, `RASTER ${W}×${H} // ANSICHT ${view.cols}×${view.rows}`));
  setText(el.mapCoords, `X ${pad3(p.x)} · Y ${pad3(p.y)}`);

  // topbar ticker
  const active = activeRelayCount(), stat = staticLevel();
  let ticker;
  if (S.flags.ended === 'open') ticker = L('VESPER-9 // OPEN FEED // THE CITY IS LISTENING // ALL RELAYS LIVE', 'VESPER-9 // OFFENER KANAL // DIE STADT HÖRT ZU // ALLE RELAIS AKTIV');
  else if (S.flags.ended === 'deal') ticker = L('VESPER-9 // MERIDIAN THANKS YOU FOR YOUR PATIENCE // A QUIET CITY', 'VESPER-9 // MERIDIAN DANKT FÜR IHRE GEDULD // EINE STILLE STADT');
  else if (S.flags.ended === 'true') ticker = L('VESPER-9 // ALL TEN TAPES PLAYING // HALF DARK · HALF BLAZING · WHOLLY AWAKE', 'VESPER-9 // ALLE ZEHN BÄNDER LAUFEN // HALB DUNKEL · HALB HELL · GANZ WACH');
  else ticker = L(`VESPER-9 // GRID ${String(stat).padStart(2, '0')}% STATIC // RELAYS ${active}/5 // ACID DRIZZLE`, `VESPER-9 // RASTER ${String(stat).padStart(2, '0')}% RAUSCHEN // RELAIS ${active}/5 // SAURER NIESEL`);
  if (EVO && EVO.manifest && EVO.manifest.ticker) ticker = (LANG === 'de' ? EVO.manifest.ticker.de : EVO.manifest.ticker.en) || ticker;
  setText(el.ticker, ticker);
  el.app.dataset.ending = S.flags.ended || '';

  // mission panel
  const obj = getObjective();
  setText(el.missionId, obj.id);
  setText(el.missionTitle, obj.title);
  setText(el.missionText, obj.text);
  let navHtml;
  if (obj.target) {
    const nv = navInfo(obj.target);
    navHtml = `<span class="nav-arrow">${nv.arrow}</span><span>${esc(obj.target.label)}</span><span class="nav-dist">${nv.d} m</span>`;
    el.missionNav.classList.remove('none');
  } else {
    navHtml = `<span class="nav-arrow">∞</span><span>${T('NO ACTIVE THREAD', 'KEINE AKTIVE SPUR')}</span><span class="nav-dist">${T('FREE ROAM', 'FREIES SPIEL')}</span>`;
    el.missionNav.classList.add('none');
  }
  setHTML(el.missionNav, navHtml);
  setHTML(el.relayTrack, RELAYS.map(r =>
    `<div class="rkey ${S.relays[r.id] ? 'on' : ''}" title="${S.relays[r.id] ? T('ONLINE', 'AKTIV') : T('DARK', 'DUNKEL')} — ${esc(relayName(r))}"><b>${S.relays[r.id] ? '◈' : '◇'}</b><span>${esc(relayShort(r))}</span></div>`
  ).join(''));
  if (S.flags.side === 0) {
    el.sideJob.hidden = true;
  } else {
    el.sideJob.hidden = false;
    el.sideJob.classList.toggle('done', S.flags.side === 2);
    setText(el.sideState, S.flags.side === 1 ? T('ACTIVE', 'AKTIV') : T('DELIVERED', 'GELIEFERT'));
    setText(el.sideText, S.flags.side === 1
      ? T("Hot delivery · carry Mama's sealed packet to K-0 on Pier 9, Drowned Docks.", 'Heiße Lieferung · Bring Mama Volts versiegeltes Paket zu K-0 an Pier 9 in den Ersoffenen Docks.')
      : T('Delivered. K-0 owes Mama a phone call. (+40c)', 'Geliefert. K-0 schuldet Mama einen Anruf. (+40c)'));
  }

  // footer cooldowns
  setText(el.footBlink, DIR_ARROW[S.player.dir] + ' ' + (blinkCD > 0 ? blinkCD.toFixed(1) + 's' : T('READY', 'BEREIT')));
  el.footBlink.classList.toggle('cool', blinkCD > 0);
  setText(el.footPulse, pulseCD > 0 ? pulseCD.toFixed(1) + 's' : T('READY', 'BEREIT'));
  el.footPulse.classList.toggle('cool', pulseCD > 0);
  el.tBlink.classList.toggle('cooling', blinkCD > 0);
  el.tScan.classList.toggle('cooling', pulseCD > 0);

  // static / wave footer
  setText(el.valStatic, stat + '%');
  setText(el.sigFreq, (88 + activeRelayCount() * 3.7).toFixed(1) + ' MHz');
  if (S.flags.ended === 'open') setText(el.sigFoot, T('CITY-WIDE FEED · OPEN MIC', 'STADTWEITER KANAL · OFFENES MIKRO'));
  else if (S.flags.ended === 'deal') setText(el.sigFoot, T('MERIDIAN WEATHER · PERPETUAL CALM', 'MERIDIAN-WETTER · EWIGE RUHE'));
  else if (S.flags.ended === 'true') setText(el.sigFoot, T('TEN TAPES · ALL RELAYS SINGING', 'ZEHN BÄNDER · ALLE RELAIS SINGEN MIT'));
  else setText(el.sigFoot, T('ACID DRIZZLE · 14°C · WIND ↗', 'SAURER NIESEL · 14 °C · WIND ↗'));

  // map coordinate count
  setText(el.mapCount, Object.values(S.nodes).filter(Boolean).length + '/' + NODES.length);
  syncSignalIdle();
  updatePrompt();
}

function renderWave(force = false) {
  if (!el.wave) return;
  const stat = staticLevel() + (S.flags.ended ? 6 : 0);
  const amp = 2 + stat * .34;
  const n = 62, pts = [], pts2 = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n * 280;
    const env = Math.sin(Math.PI * i / n);
    const y1 = 21 + (Math.sin(i * 1.37 + idleTicker * 3.1) * .55 + Math.sin(i * .61 - idleTicker * 2.2) * .45 + (Math.random() - .5) * .7) * amp * env;
    const y2 = 21 + (Math.sin(i * .93 - idleTicker * 1.7) * .6 + (Math.random() - .5) * .5) * amp * .7 * env;
    pts.push(x.toFixed(1) + ',' + y1.toFixed(1));
    pts2.push(x.toFixed(1) + ',' + y2.toFixed(1));
  }
  el.wave.innerHTML = `<line class="wbase" x1="0" y1="21" x2="280" y2="21"></line>` +
    `<polyline class="wghost" points="${pts2.join(' ')}"></polyline><polyline class="wline" points="${pts.join(' ')}"></polyline>`;
}

/* =========================================================================
   08b · SIGNAL FEED — small SVG scene slot + idle telemetry
   Pre-rendered art is inlined into ART_LIBRARY. A future server endpoint can
   provide live SVGs via window.HALF_LIGHT_ART.setEndpoint()/HALF_LIGHT_ART_ENDPOINT:
     URL template with {id}, or base URL (client adds ?id=...). The endpoint
     receives the scene id (sector-<id>, interact-<type>) and should return SVG.
   ========================================================================= */
const SIGNAL_INTERACTIONS = {
  'interact-relay': { badgeEn:'INTERACT', badgeDe:'KONTAKT', capEn:'CARRIER RELAY', capDe:'TRÄGERRELAIS', code:'i:relay' },
  'interact-npc': { badgeEn:'INTERACT', badgeDe:'KONTAKT', capEn:'DIALOGUE CHANNEL', capDe:'DIALOGKANAL', code:'i:npc' },
  'interact-vending': { badgeEn:'INTERACT', badgeDe:'KONTAKT', capEn:'VENDING LINK', capDe:'AUTOMATEN-LINK', code:'i:vend' },
  'interact-tower': { badgeEn:'INTERACT', badgeDe:'KONTAKT', capEn:'BROADCAST CONSOLE', capDe:'SENDEKONSOLE', code:'i:tower' },
  'interact-echo': { badgeEn:'INTERACT', badgeDe:'KONTAKT', capEn:'RECOVERED MEMORY', capDe:'GEFUNDENE ERINNERUNG', code:'i:echo' },
};
const SIGNAL_FALLBACK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 132"><rect width="240" height="132" fill="#070a13"/><polygon points="120,42 144,66 120,90 96,66" fill="none" stroke="#ffd08a" stroke-width="2"/><circle cx="120" cy="66" r="4" fill="#63e6f0"/></svg>';
const SIGNAL = {
  mode: 'idle', scene: null, pending: null, token: 0, timer: 0,
  endpoint: (typeof window.HALF_LIGHT_ART_ENDPOINT === 'string' ? window.HALF_LIGHT_ART_ENDPOINT : ''),
  cache: new Map(),
};
const SIGNAL_DOCK_MQ = window.matchMedia('(min-width: 1000px) and (min-height: 600px)');
function placeStatusBar() {
  if (!el.statusBar || !el.statusDock || !el.layout) return;
  if (SIGNAL_DOCK_MQ.matches) {
    if (el.statusBar.parentElement !== el.statusDock) el.statusDock.appendChild(el.statusBar);
  } else if (el.statusBar.parentElement !== el.app) {
    el.app.insertBefore(el.statusBar, el.layout);
  }
}
function signalEndpoint() {
  return SIGNAL.endpoint || (typeof window.HALF_LIGHT_ART_ENDPOINT === 'string' ? window.HALF_LIGHT_ART_ENDPOINT : '');
}
function signalRemoteUrl(id) {
  const ep = signalEndpoint(); if (!ep) return '';
  if (ep.includes('{id}')) return ep.replace(/\{id\}/g, encodeURIComponent(id));
  return ep + (ep.includes('?') ? '&' : '?') + 'id=' + encodeURIComponent(id);
}
function sanitizeSignalSvg(raw) {
  const txt = String(raw || '').trim();
  if (!/^<svg[\s>]/i.test(txt)) return '';
  let doc;
  try { doc = new DOMParser().parseFromString(txt, 'image/svg+xml'); } catch (e) { return ''; }
  if (!doc || !doc.documentElement || doc.documentElement.nodeName.toLowerCase() !== 'svg') return '';
  if (doc.getElementsByTagName('parsererror').length) return '';
  doc.querySelectorAll('script, foreignObject, iframe, object, embed, image, a').forEach(n => n.remove());
  for (const node of doc.querySelectorAll('*')) {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase(), val = attr.value;
      if (name.startsWith('on') || name === 'style' || /javascript:/i.test(val) ||
          /url\s*\(\s*['"]?(?!#)/i.test(val) ||
          ((name === 'href' || name === 'xlink:href') && !val.trim().startsWith('#'))) node.removeAttribute(attr.name);
    }
  }
  try { return new XMLSerializer().serializeToString(doc.documentElement); } catch (e) { return ''; }
}
function signalSvgFor(id) {
  if (!SIGNAL.cache.has(id)) SIGNAL.cache.set(id, sanitizeSignalSvg(ART_LIBRARY[id] || ''));
  return SIGNAL.cache.get(id);
}
function signalMeta(id) {
  if (typeof id === 'string' && id.startsWith('sector-')) {
    const d = DISTRICT[id.slice(7)];
    if (d) return { badge: T('SECTOR', 'SEKTOR'), caption: `${T('SECTOR', 'SEKTOR')} ${d.sector} // ${dName(d)}`, code: 's:' + d.sector };
  }
  const it = SIGNAL_INTERACTIONS[id];
  if (it) return { badge: T(it.badgeEn, it.badgeDe), caption: T(it.capEn, it.capDe), code: it.code };
  const raw = String(id || '').replace(/^(interact|sector)-/, '').replace(/-/g, ' ').toUpperCase();
  return { badge: T('SIGNAL', 'SIGNAL'), caption: raw || 'EXT', code: 'ext' };
}
function signalSetSvg(svg) {
  if (!el.scArt) return;
  if (!svg) { el.scArt.innerHTML = `<div class="sc-art-missing">${T('NO VISUAL', 'KEIN BILD')}</div>`; return; }
  el.scArt.innerHTML = svg;
  const node = el.scArt.querySelector('svg');
  if (node) {
    node.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    node.setAttribute('aria-hidden', 'true');
    node.removeAttribute('role');
    node.removeAttribute('aria-label');
  }
}
async function signalFetchRemote(id, token) {
  const url = signalRemoteUrl(id); if (!url) return;
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store', headers: { Accept: 'image/svg+xml' } });
    if (!res.ok) return;
    const clean = sanitizeSignalSvg(await res.text());
    if (!clean) return;
    if (SIGNAL.token !== token || SIGNAL.mode !== 'art' || SIGNAL.scene !== id) return;
    signalSetSvg(clean);
  } catch (e) { /* keep the pre-rendered fallback */ }
  finally { clearTimeout(to); }
}
function syncSignalIdle() {
  if (!el.scIdle || !el.signalCard) return;
  const p = S.player;
  const d = districtAt(p.x, p.y) || { sector:'--', name:{en:'THE GRID', de:'DAS NETZ'}, desc:{en:'between districts', de:'zwischen den Bezirken'} };
  setText(el.scIdx, T('SECTOR ', 'SEKTOR ') + d.sector);
  setText(el.scName, dName(d));
  setText(el.scDesc, dDesc(d));
  setText(el.scXY, 'X ' + pad3(p.x) + ' · Y ' + pad3(p.y));
  setText(el.scStatic, staticLevel() + '% ' + T('STATIC', 'RAUSCHEN'));
  if (SIGNAL.mode === 'idle') {
    setText(el.scBadge, T('IDLE', 'RUHE'));
    setText(el.scFoot, T('AWAITING SIGNAL', 'WARTE AUF SIGNAL'));
    setText(el.scCode, 's:' + d.sector);
  }
}
function refreshSignalCard() {
  if (!el.signalCard) return;
  el.signalCard.setAttribute('aria-label', T('Signal feed', 'Signal-Feed'));
  setText(el.scLabel, T('SIGNAL FEED', 'SIGNAL-FEED'));
  if (SIGNAL.mode === 'art' && SIGNAL.scene) {
    const meta = signalMeta(SIGNAL.scene);
    setText(el.scBadge, meta.badge);
    setText(el.scFoot, meta.caption);
    setText(el.scCode, meta.code);
    if (el.scArt) el.scArt.setAttribute('aria-label', meta.caption);
  }
  syncSignalIdle();
}
function showSignalIdle() {
  if (!el.signalCard) return;
  clearTimeout(SIGNAL.timer); SIGNAL.timer = 0;
  SIGNAL.mode = 'idle'; SIGNAL.scene = null; SIGNAL.pending = null; SIGNAL.token++;
  el.signalCard.dataset.mode = 'idle'; el.signalCard.classList.remove('art-in');
  if (el.scArt) { el.scArt.hidden = true; el.scArt.innerHTML = ''; el.scArt.removeAttribute('aria-label'); }
  if (el.scIdle) el.scIdle.hidden = false;
  refreshSignalCard();
}
function resetSignalArt() {
  clearTimeout(SIGNAL.timer); SIGNAL.timer = 0;
  SIGNAL.mode = 'idle'; SIGNAL.scene = null; SIGNAL.pending = null; SIGNAL.token++;
  if (el.signalCard) { el.signalCard.dataset.mode = 'idle'; el.signalCard.classList.remove('art-in'); }
  if (el.scArt) { el.scArt.hidden = true; el.scArt.innerHTML = ''; el.scArt.removeAttribute('aria-label'); }
  if (el.scIdle) el.scIdle.hidden = false;
  refreshSignalCard();
}
function presentSignalArt(id) {
  if (!el.signalCard || !id) return;
  clearTimeout(SIGNAL.timer); SIGNAL.timer = 0;
  SIGNAL.mode = 'art'; SIGNAL.scene = id; SIGNAL.pending = null;
  const token = ++SIGNAL.token;
  const meta = signalMeta(id);
  el.signalCard.dataset.mode = 'art';
  el.signalCard.classList.remove('art-in'); void el.signalCard.offsetWidth; el.signalCard.classList.add('art-in');
  if (el.scIdle) el.scIdle.hidden = true;
  if (el.scArt) el.scArt.hidden = false;
  signalSetSvg(signalSvgFor(id) || SIGNAL_FALLBACK_SVG);
  refreshSignalCard();
  if (el.scLive) {
    el.scLive.textContent = '';
    setTimeout(() => { if (SIGNAL.mode === 'art' && SIGNAL.scene === id) el.scLive.textContent = meta.caption; }, 30);
  }
  signalFetchRemote(id, token);
}
function showSignalArt(id, opts = {}) {
  if (!id || mode !== 'play') return false;
  if (overlay && !opts.force) { SIGNAL.pending = { id }; return false; }
  presentSignalArt(id);
  return true;
}
function flushPendingSignalArt() {
  if (SIGNAL.pending && mode === 'play' && !overlay) {
    const p = SIGNAL.pending; SIGNAL.pending = null; presentSignalArt(p.id);
  }
}
window.HALF_LIGHT_ART = {
  show: (id, opts) => showSignalArt(id, opts),
  idle: showSignalIdle,
  register: (id, svg) => { const clean = sanitizeSignalSvg(svg); if (!id || !clean) return false; SIGNAL.cache.set(String(id), clean); return true; },
  setEndpoint: url => { SIGNAL.endpoint = typeof url === 'string' ? url : ''; return SIGNAL.endpoint; },
  get endpoint() { return signalEndpoint(); },
  get current() { return SIGNAL.mode === 'art' ? SIGNAL.scene : null; },
  get mode() { return SIGNAL.mode; },
  get scenes() { return Object.keys(ART_LIBRARY); },
};

/* =========================================================================
   09 · MAPS — SVG schematic, shared by sidebar and full-screen overlay
   ========================================================================= */
const MAP_LABELS = [
  ['static', 12, 8, 'start', 4.1], ['helix', 104, 7.6, 'middle', 4.5], ['gardens', 213, 8, 'end', 4.1],
  ['capsule', 8, 56, 'start', 4.1], ['underline', 104, 46.8, 'middle', 3.6], ['bazaar', 70, 64, 'start', 4.1],
  ['docks', 149.5, 53, 'start', 4.1], ['rosen', 190.5, 74.6, 'middle', 2.6],
];
// schematic footprints of the big landmarks, so the map reads as a city, not a pie chart
const MAP_PLAZAS = [
  [8, 83, 17, 12, '#ff6b99'], [39, 61, 17, 17, '#ff6b99'], [51, 96, 9, 10, '#b79dff'],
  [84, 82, 18, 14, '#ffe066'], [112, 82, 15, 11, '#ffe066'], [96, 23, 31, 12, '#63e6f0'],
  [154, 23, 27, 13, '#7ef0b8'], [149, 60, 27, 18, '#7aa2ff'], [40, 24, 22, 16, '#ffd08a'],
];
const MAP_BUILDINGS = [
  [42, 63, 11, 9, '#ffd08a'], [85, 85, 9, 6, '#ff9b62'], [115, 83, 9, 4, '#63e6f0'],
  [100, 7, 23, 8, '#63e6f0'], [155, 7, 25, 11, '#7ef0b8'], [152, 62, 19, 10, '#7aa2ff'],
  [47, 33, 10, 5, '#ff6257'], [45, 25, 11, 7, '#ff6257'], [52, 98, 7, 7, '#b79dff'],
  [210, 67, 5, 6, '#7aa2ff'], [200, 81, 16, 4, '#ffd08a'],
];
function mapBaseMarkup(big) {
  return `
    <rect class="mp-bg" x="0" y="0" width="220" height="112"></rect>
    <g class="mp-grid">${mapGridLines()}</g>
    ${DISTRICTS.slice().sort((a, b) => (a.id === 'rosen' ? 1 : 0) - (b.id === 'rosen' ? 1 : 0)).map(d => {
      const [x0, y0, x1, y1] = d.rect;
      return `<rect class="mp-dist${d.id === 'rosen' ? ' mp-rosen' : ''}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${d.color}" stroke="${d.color}" stroke-width="${big ? .32 : .55}"></rect>`;
    }).join('')}
    <path class="mp-water" d="M198 58 H220 V112 H185 V99 H198 Z"></path>
    <path class="mp-water" d="M208 90 L215 90 L213 94 L209 94 Z" opacity=".3"></path>
    ${MAP_PLAZAS.map(([x, y, w, h, c]) => `<rect class="mp-plaza" x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"></rect>`).join('')}
    ${MAP_BUILDINGS.map(([x, y, w, h, c]) => `<rect class="mp-landmark" x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${c}" stroke-width="${big ? .25 : .4}"></rect>`).join('')}
    <rect class="mp-under" x="63" y="42" width="81" height="14"></rect>
    <path class="mp-road" d="M63 42 H144 M63 56 H144" stroke-width="${big ? .75 : 1.15}"></path>
    <path class="mp-road-major" d="M2 21 H217 M2 79 H217 M32 2 V109 M104 2 V109 M182 2 V109" stroke-width="${big ? 1.35 : 2.2}"></path>
    <path class="mp-road-dash" d="M2 21 H217 M2 79 H217 M32 2 V109 M104 2 V109 M182 2 V109" stroke-width="${big ? .25 : .38}"></path>
    ${big ? MAP_LABELS.map(([id, x, y, anchor, fs]) => `<text class="mp-label ${fs > 4.2 ? 'big' : ''}" x="${x}" y="${y}" text-anchor="${anchor}" font-size="${fs}">${esc(id === 'rosen' ? 'ROSEN' : dName(DISTRICT[id]))}</text>`).join('') : ''}
    <g class="mp-dyn"></g>`;
}
function mapGridLines() {
  let s = '';
  for (let x = 10; x < 220; x += 10) s += `<line x1="${x}" y1="0" x2="${x}" y2="112"></line>`;
  for (let y = 8; y < 112; y += 8) s += `<line x1="0" y1="${y}" x2="220" y2="${y}"></line>`;
  return s;
}
function buildMapSvg(big) {
  return `<svg class="map-svg ${big ? 'big' : 'small'}" ${big ? 'id="map-big"' : 'id="map-mini"'} viewBox="0 0 220 112" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${mapBaseMarkup(big)}</svg>`;
}
function dynamicMapMarkup(big) {
  const p = S.player;
  const rNode = big ? 1.35 : 2.3, sw = big ? .46 : 1.05;
  const disc = NODES.filter(n => S.nodes[n.id]);
  let out = '';
  // links from home to discovered jacks (teleport mesh)
  if (disc.length > 1) {
    const home = NODE.home;
    for (const n of disc) {
      if (n.id === 'home') continue;
      const mx = (home.x + n.x) / 2 + (n.y - home.y) * .06, my = (home.y + n.y) / 2 - (n.x - home.x) * .06;
      out += `<path class="mp-path" d="M${home.x} ${home.y} Q${mx.toFixed(1)} ${my.toFixed(1)} ${n.x} ${n.y}" stroke-width="${big ? .26 : .42}"></path>`;
    }
  }
  for (const n of disc) {
    const onPath = n.x === p.x && n.y === p.y;
    out += `<circle class="mp-node on" cx="${n.x}" cy="${n.y}" r="${onPath ? rNode * 1.25 : rNode}" stroke-width="${sw}"></circle>`;
  }
  for (const r of RELAYS) if (S.relays[r.id]) {
    out += `<rect class="mp-relay on" x="${r.x - rNode * .85}" y="${r.y - rNode * .85}" width="${rNode * 1.7}" height="${rNode * 1.7}" transform="rotate(45 ${r.x} ${r.y})" stroke-width="${sw}"></rect>`;
  }
  const obj = getObjective();
  if (obj.target) {
    const t = obj.target, rr = big ? 2.7 : 4.6;
    out += `<circle class="mp-obj" cx="${t.x}" cy="${t.y}" r="${rr}" stroke-width="${big ? .55 : .95}"></circle><circle class="mp-obj-core" cx="${t.x}" cy="${t.y}" r="${big ? .85 : 1.35}"></circle>`;
  }
  if (S.flags.side === 1) {
    const k = NPCS.k0, rr2 = big ? 2.2 : 3.6;
    out += `<circle class="mp-side" cx="${k.x}" cy="${k.y}" r="${rr2}" stroke-width="${big ? .45 : .8}" stroke-dasharray="${big ? '.8 1.1' : '1.4 1.8'}"></circle>`;
  }
  { const rf = S.flags.rosen || {}, gs = big ? 1.3 : 2.2, gsw = big ? .6 : 1.1;
    out += `<rect class="mp-rosen-gate${rf.open ? ' on' : ''}${rf.pass && !rf.open ? ' ready' : ''}" x="${ROSEN_GATE.x - gs}" y="${ROSEN_GATE.y - gs}" width="${gs * 2}" height="${gs * 2}" stroke-width="${gsw}" transform="rotate(45 ${ROSEN_GATE.x} ${ROSEN_GATE.y})"></rect>`;
  }
  // player marker with facing wedge
  const deg = S.player.dir === 'right' ? 0 : S.player.dir === 'down' ? 90 : S.player.dir === 'left' ? 180 : 270;
  const pr = big ? 1.55 : 2.6, wr = big ? 2.4 : 3.9;
  out += `<g transform="translate(${p.x} ${p.y})"><path class="mp-player-wedge" d="M${wr} 0 L${-wr * .45} ${-wr * .62} L${-wr * .45} ${wr * .62} Z" transform="rotate(${deg})"></path><circle class="mp-player" r="${pr}" stroke-width="${big ? .35 : .7}"></circle></g>`;
  return out;
}
function renderMaps() {
  document.querySelectorAll('svg.map-svg').forEach(svg => {
    const dyn = svg.querySelector('.mp-dyn'); if (!dyn) return;
    dyn.innerHTML = dynamicMapMarkup(svg.classList.contains('big'));
  });
}
function initMaps() {
  el.mapWrap.innerHTML = buildMapSvg(false);
}

/* =========================================================================
   10 · VIEWPORT + WORLD RENDERING
   ========================================================================= */
function ensureRuler() {
  if (rulerEl) return;
  rulerEl = document.createElement('span');
  rulerEl.setAttribute('aria-hidden', 'true');
  rulerEl.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;pointer-events:none;font-family:var(--mono);font-weight:500;letter-spacing:0;font-size:100px;line-height:1;';
  rulerEl.textContent = 'M'.repeat(64);
  document.body.appendChild(rulerEl);
}
function charWidthAt(size) {
  ensureRuler();
  rulerEl.style.fontSize = size + 'px';
  const w = rulerEl.getBoundingClientRect().width / 64;
  return w > 0 ? w : size * .6;
}
function chooseFontSize(rect) {
  if (window.innerWidth <= 700) return 11;
  if (window.innerWidth <= 1024) return 13;
  if (window.innerHeight <= 730) return 13;
  if (window.innerWidth >= 1700 && rect.height > 580) return 16;
  return 15;
}
function fitViewport() {
  if (!el.viewport) return;
  const rect = el.viewport.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 40) return;
  const fs = chooseFontSize(rect);
  const lh = Math.round(fs * 1.16 * 10) / 10;
  const cw = charWidthAt(fs);
  const vcs = getComputedStyle(el.viewport);
  const padX = (parseFloat(vcs.paddingLeft) || 0) + (parseFloat(vcs.paddingRight) || 0);
  const availW = Math.max(200, rect.width - padX);
  let cols = Math.floor((availW - 6) / cw);
  let rows = Math.floor((rect.height - 4) / lh);
  cols = Math.max(27, Math.min(136, cols));
  rows = Math.max(14, Math.min(46, rows));
  view.fs = fs; view.charW = cw; view.linePx = lh; view.cols = cols; view.rows = rows;
  el.grid.style.fontSize = fs + 'px';
  el.grid.style.lineHeight = lh + 'px';
  el.grid.style.setProperty('--hl-lh', lh + 'px');
  renderWorld();
  syncHud();
  renderMaps();
}

const ESC_CH = { '<': '&lt;', '>': '&gt;', '&': '&amp;' };
function renderWorld() {
  if (!el.grid) return;
  const cols = view.cols, rows = view.rows;
  let camX = cp(S.player.x - Math.floor(cols / 2), 0, Math.max(0, W - cols));
  let camY = cp(S.player.y - Math.floor(rows / 2), 0, Math.max(0, H - rows));
  if (cols > W) camX = 0; if (rows > H) camY = 0;
  view.camX = camX; view.camY = camY;
  const over = new Map();
  const vis = (x, y) => x >= camX && x < camX + cols && y >= camY && y < camY + rows;
  for (const t of trails) {
    if (!vis(t.x, t.y)) continue;
    const ratio = t.life / t.max;
    over.set(ID(t.x, t.y), { ch: ratio > .58 ? '░' : ratio > .28 ? '·' : '.', cls: ratio > .5 ? 'tr1' : 'tr2' });
  }
  for (const e of ECHOES) if (!S.echoes[e.id] && vis(e.x, e.y)) over.set(ID(e.x, e.y), { ch: '✦', cls: 'echo' });
  for (const n of NODES) if (vis(n.x, n.y)) over.set(ID(n.x, n.y), { ch: S.nodes[n.id] ? '◎' : '○', cls: S.nodes[n.id] ? 'node' : 'node0' });
  for (const r of RELAYS) if (vis(r.x, r.y)) over.set(ID(r.x, r.y), { ch: '◈', cls: S.relays[r.id] ? 'relayon' : 'relay' });
  if (vis(TOWER.x, TOWER.y)) over.set(ID(TOWER.x, TOWER.y), { ch: '☼', cls: (activeRelayCount() >= 5 || S.flags.ended) ? 'towerready' : 'tower' });
  for (const v of VENDING) if (vis(v.x, v.y)) over.set(ID(v.x, v.y), { ch: '▣', cls: 'vend' });
  for (const n of Object.values(NPCS)) if (vis(n.x, n.y)) over.set(ID(n.x, n.y), { ch: n.ch, cls: n.kind === 'key' ? 'npc' : 'amb' });
  over.set(ID(S.player.x, S.player.y), { ch: '@', cls: 'pl' });

  const out = [];
  for (let vy = 0; vy < rows; vy++) {
    const wy = camY + vy;
    let row = '', runCls = null, run = '';
    for (let vx = 0; vx < cols; vx++) {
      const wx = camX + vx;
      let ch = ' ', cls = 'c-k';
      if (wx >= 0 && wx < W && wy >= 0 && wy < H) {
        const i = wy * W + wx, o = over.get(i);
        if (o) { ch = o.ch; cls = 'c-' + o.cls; }
        else { ch = CH[i]; cls = 'c-' + CL[i]; }
      }
      const safe = ESC_CH[ch] || ch;
      if (cls === runCls) run += safe;
      else {
        if (runCls !== null) row += '<span class="' + runCls + '">' + run + '</span>';
        runCls = cls; run = safe;
      }
    }
    if (runCls !== null) row += '<span class="' + runCls + '">' + run + '</span>';
    out.push('<div class="grid-row">' + row + '</div>');
  }
  el.grid.innerHTML = out.join('');
}

function addTrail(x, y, ch, cls, life) {
  trails.push({ x, y, ch, cls, life, max: life });
  if (trails.length > 90) trails = trails.slice(-80);
}
function fadeTrails(dt) {
  if (!trails.length) return false;
  let changed = false;
  for (const t of trails) { t.life -= dt; if (t.life <= 0) changed = true; }
  if (changed) trails = trails.filter(t => t.life > 0);
  return changed;
}

/* =========================================================================
   11 · CORE ACTIONS — step, blink, scan, warp, blackout
   ========================================================================= */
function discoverNode(id, quiet = false) {
  if (S.nodes[id]) return false;
  const n = NODE[id]; if (!n) return false;
  S.nodes[id] = true; saveDirty = true;
  if (!quiet) {
    const nEn = esc(txL(n.name, 'en')), nDe = esc(txL(n.name, 'de'));
    const dist = DISTRICT[n.district].name;
    addLogL('NET', `Jack mapped — <strong>${nEn}</strong> · ${esc(dist.en)} <span class="dim">(press T to warp)</span>`,
                   `Jack eingelesen — <strong>${nDe}</strong> · ${esc(dist.de)} <span class="dim">(T zum Warpen)</span>`);
    showToastL('JACK MAPPED // ' + nEn, 'JACK EINGELESEN // ' + nDe, 'good', 2500);
    Sound.blip(760, .035);
  }
  renderMaps(); syncHud();
  return true;
}
function afterStep() {
  const p = S.player;
  const d = districtAt(p.x, p.y);
  if (d) {
    if (lastRuntimeDistrict !== d.id) {
      const prevDistrict = lastRuntimeDistrict;
      lastRuntimeDistrict = d.id; showDistrictBanner(d); Sound.setMood(d.id); evoEmit('district', { id: d.id, name: dName(d) }); showSignalArt('sector-' + d.id);
      if (!seenDistricts.has(d.id)) {
        seenDistricts.add(d.id);
        addLogL('MAP', `<strong>${esc(d.name.en)}</strong> — ${esc(d.desc.en)}.`, `<strong>${esc(d.name.de)}</strong> — ${esc(d.desc.de)}.`);
        if (d.id === 'static') addLogL('TIP', 'Red <strong>!</strong> fields are static bleed. Do not stand in them — blink across or sprint. Amber <strong>▚</strong> walls are cracked: blink through.',
                                              'Rote <strong>!</strong>-Felder sind Rauschen. Stell dich nicht hinein — blink dich durch oder sprint. Bernsteinfarbene <strong>▚</strong>-Wände sind rissig: blink hindurch.');
        if (d.id === 'rosen') addLogL('TIP', 'Rosen House: the Voigt-Kampff room is north-west, the opera room north-east, the kipple room south, and a latched back room hides behind it.',
                                            'Rosen-Haus: Der Voigt-Kampff-Raum liegt nordwestlich, der Opernraum nordöstlich, der Kipple-Raum südlich, und dahinter verbirgt sich ein verriegelter Hinterraum.');
      }
      if (prevDistrict !== null && prevDistrict !== d.id) maybeAutoEvolve('district', { id: d.id });
    }
  } else lastRuntimeDistrict = null;
  for (const n of NODES) {
    if (!S.nodes[n.id] && Math.hypot(n.x - p.x, n.y - p.y) <= 4.2) discoverNode(n.id);
  }
  for (const n of NODES) {
    if (S.nodes[n.id] && n.x === p.x && n.y === p.y && S.lastNode !== n.id) { S.lastNode = n.id; saveDirty = true; }
  }
  collectEchoAt(p.x, p.y);
  renderWorld(); syncHud(); renderMaps(); saveDirty = true;
}
function tryMove(dir, sprint = false) {
  setFacing(dir);
  const [dx, dy] = DIRV[dir], p = S.player;
  const nx = p.x + dx, ny = p.y + dy;
  if (!inb(nx, ny) || SOL[ID(nx, ny)] || isLockedEntity(nx, ny)) return false;
  if (sprint) addTrail(p.x, p.y, '·', 'tr1', .24);
  p.x = nx; p.y = ny; S.stats.steps++;
  lastStepAlt = !lastStepAlt;
  Sound.step(lastStepAlt);
  afterStep();
  return true;
}
function doBlink() {
  if (mode !== 'play' || overlay) return;
  if (blinkCD > 0) { Sound.error(); return; }
  const p = S.player, dx = p.dx, dy = p.dy;
  let best = null;
  for (let d = 1; d <= BLINK_RANGE; d++) {
    const nx = p.x + dx * d, ny = p.y + dy * d;
    if (!inb(nx, ny)) break;
    if (!SOL[ID(nx, ny)] && !isLockedEntity(nx, ny) && !rosenGatedTile(nx, ny)) best = { x: nx, y: ny, d };
  }
  if (!best) {
    blinkCD = .25; Sound.error();
    showToastL('BLINK FIZZLED // no landing signal', 'BLINK FEHLGESCHLAGEN // kein Landesignal', 'warn', 1500);
    syncHud(); return;
  }
  const from = { x: p.x, y: p.y };
  for (let d = 1; d < best.d; d++) addTrail(from.x + dx * d, from.y + dy * d, '░', d % 2 ? 'tr2' : 'tr1', .52 - d * .04);
  addTrail(best.x, best.y, '░', 'tr1', .42);
  p.x = best.x; p.y = best.y; blinkCD = 1.6; S.stats.blinks++; evoEmit('blink', { x: best.x, y: best.y, d: best.d, dist: best.d });
  Sound.blink(); triggerGlitch(170);
  showToastL(`BLINK ×${best.d} // phase shift`, `BLINK ×${best.d} // Phasenversatz`, '', 1300);
  afterStep(); renderWorld();
}
function triggerScan() {
  if (mode !== 'play' || overlay) return;
  if (pulseCD > 0) { Sound.error(); return; }
  pulseCD = 1.6; S.stats.scans++;
  triggerPulseVis(); Sound.scan();
  const p = S.player; let found = 0;
  for (const n of NODES) {
    if (!S.nodes[n.id] && Math.hypot(n.x - p.x, n.y - p.y) <= 18) { if (discoverNode(n.id)) found++; }
  }
  let nearest = null, nd = 18;
  for (const e of ECHOES) {
    if (S.echoes[e.id]) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d <= nd) { nd = d; nearest = e; }
  }
  if (nearest) {
    const tEn = esc(txL(nearest.title, 'en')), tDe = esc(txL(nearest.title, 'de'));
    addLogL('SCAN', `Echo signature <strong>${Math.round(nd)}m ${arrowTo(nearest.x - p.x, nearest.y - p.y)}</strong> — <strong>${tEn}</strong>`,
                    `Echo-Signatur <strong>${Math.round(nd)}m ${arrowTo(nearest.x - p.x, nearest.y - p.y)}</strong> — <strong>${tDe}</strong>`);
  }
  if (!found && !nearest) addLogL('SCAN', 'Band clear — no new jacks or echo signatures in pulse range.', 'Band sauber — keine neuen Jacks oder Echo-Signaturen in Reichweite.');
  evoEmit('scan', { found, nearest: nearest ? nearest.id : null });
  pulseCD = 1.6; syncHud(); saveDirty = true;
}
function warpTo(id) {
  const n = NODE[id];
  if (!n || !S.nodes[id]) { Sound.error(); return; }
  if (S.player.x === n.x && S.player.y === n.y) {
    addLogL('NET', 'You are already standing on that jack.', 'Du stehst bereits auf diesem Jack.');
    return;
  }
  trails = [];
  S.player.x = n.x; S.player.y = n.y; setFacing('down');
  S.stats.warps++; S.lastNode = id;
  blinkCD = 0;
  Sound.warp(); triggerGlitch(460);
  const nEn = esc(txL(n.name, 'en')), nDe = esc(txL(n.name, 'de')), dn = DISTRICT[n.district].name;
  addLogL('NET', `Warp complete — <strong>${nEn}</strong> · ${esc(dn.en)}.`, `Warp abgeschlossen — <strong>${nDe}</strong> · ${esc(dn.de)}.`);
  showToastL('WARP // ' + nEn, 'WARP // ' + nDe, 'good', 2400);
  afterStep(); renderWorld(); triggerGlitch(360);
  saveGame();
  evoEmit('warp', { id, x: n.x, y: n.y });
}
function blackout() {
  const prev = S.lastNode;
  const node = (NODE[prev] && S.nodes[prev]) ? NODE[prev] : NODE.home;
  S.credits = Math.max(0, S.credits - 15);
  S.integrity = Math.round(S.maxIntegrity * .6);
  S.stamina = 1; exhausted = false;
  S.player.x = node.x; S.player.y = node.y; setFacing('down'); S.lastNode = node.id;
  trails = []; blinkCD = 0;
  triggerGlitch(560); Sound.error();
  const bEn = esc(txL(node.name, 'en')), bDe = esc(txL(node.name, 'de'));
  addLogL('FAIL', `Uplink lost. Rebooted at <strong>${bEn}</strong>. <strong>-15c</strong>`, `Uplink verloren. Neu gestartet an <strong>${bDe}</strong>. <strong>-15c</strong>`);
  showToastL('UPLINK LOST // rebooted at ' + bEn, 'UPLINK VERLOREN // Neustart an ' + bDe, 'warn', 3200);
  afterStep(); renderWorld(); saveGame();
}

/* =========================================================================
   12 · OVERLAYS — shared shell, focus, keyboard + click routing
   ========================================================================= */
function winDots() { return '<span class="win-dots"><i></i><i></i><i></i></span>'; }
function modalShell(path, right, bodyHtml) {
  return `<div class="modal-head">${winDots()}<span class="mh-path">${esc(path)}</span><span class="mh-right">${esc(right)}</span></div><div class="modal-body">${bodyHtml}</div>`;
}
function choiceBtn(i, label, cls = '', disabled = false) {
  return `<button type="button" class="choice-btn ${cls}" data-choice="${i}"${disabled ? ' disabled aria-disabled="true"' : ''}><span class="num">${pad2(i + 1)}</span><span>${label}</span><span class="arrow">▸</span></button>`;
}
function openOverlay(opts) {
  clearDirs();
  try { el.cmd.blur(); } catch (e) {}
  if (overlay && overlay.type === 'pulse') pulse = null;
  overlay = Object.assign({ type:'generic', handlers:[], closable:true }, opts);
  el.overlayCard.className = 'modal' + (overlay.wide ? ' wide' : '');
  el.overlayCard.setAttribute('aria-label', overlay.ariaLabel || 'Terminal dialog');
  el.overlayCard.innerHTML = overlay.html;
  el.overlay.hidden = false;
  const first = el.overlayCard.querySelector('[data-choice]:not([disabled])');
  if (first) first.focus({ preventScroll:true });
  else { el.overlayCard.tabIndex = -1; el.overlayCard.focus({ preventScroll:true }); }
  renderMaps(); syncHud();
  evoEmit('overlay', { type: overlay.type, open: true });
}
function closeOverlay() {
  if (!overlay) return;
  const old = overlay;
  overlay = null; pulse = null;
  el.overlay.hidden = true; el.overlayCard.innerHTML = '';
  el.overlayCard.className = 'modal';
  if (old.onClose) { try { old.onClose(); } catch (e) {} }
  evoEmit('overlay', { type: old.type, open: false });
  if (mode === 'play') { saveGame(); renderWorld(); syncHud(); renderMaps(); updatePrompt(); el.viewport.focus({ preventScroll:true }); flushPendingSignalArt(); if (typeof EVO !== 'undefined' && EVO.autoState && EVO.autoState.pending) scheduleAutoQuestion(650); }
  else if (mode === 'title') { (el.btnResume.hidden ? el.btnStart : el.btnResume).focus({ preventScroll:true }); }
}
const OVERLAY_FOCUSABLE = '[data-choice]:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]';
function cycleOverlayFocus(dir) {
  const btns = Array.from(el.overlayCard.querySelectorAll(OVERLAY_FOCUSABLE)).filter(b => b.offsetParent !== null);
  if (!btns.length) return;
  let idx = btns.indexOf(document.activeElement);
  idx = idx < 0 ? 0 : (idx + dir + btns.length) % btns.length;
  btns[idx].focus({ preventScroll:true });
}
function handleOverlayKey(e) {
  if (!overlay || e.repeat) return;
  const tgt = e.target;
  const typing = !!(tgt && tgt.closest && tgt.closest('input, textarea, select'));
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    e.preventDefault();
    if (overlay.type === 'ending' || overlay.closable === false) return;
    closeOverlay(); return;
  }
  if (typing) return;
  if (e.key === 'Tab') { e.preventDefault(); cycleOverlayFocus(e.shiftKey ? -1 : 1); return; }
  if (overlay.type === 'pulse') {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); lockPulse(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cycleOverlayFocus(e.key === 'ArrowDown' ? 1 : -1); return; }
    if (/^[1-9]$/.test(e.key)) {
      const b = el.overlayCard.querySelector(`[data-choice="${Number(e.key) - 1}"]:not([disabled])`);
      if (b) { e.preventDefault(); b.click(); }
    }
    return;
  }
  if (overlay.type === 'warp' && k === 't') { e.preventDefault(); closeOverlay(); return; }
  if (overlay.type === 'map' && k === 'm') { e.preventDefault(); closeOverlay(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cycleOverlayFocus(e.key === 'ArrowDown' ? 1 : -1); return; }
  if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const b = el.overlayCard.querySelector(`[data-choice="${Number(e.key) - 1}"]:not([disabled])`);
    if (b) { e.preventDefault(); b.click(); }
  }
}

/* =========================================================================
   13 · MANUAL, MAP, WARP, VENDING, ECHO TAPE
   ========================================================================= */
function manualBodyEn() {
  return `
  <div class="manual-grid">
    <div class="manual-col">
      <h3>RUN THE CITY</h3>
      <div class="keyrow"><kbd>WASD / ↑↓←→</kbd><span><b>Run.</b> Hold a direction — Rook moves fast.</span></div>
      <div class="keyrow"><kbd>SHIFT</kbd><span><b>Sprint.</b> Hold while running. Drains Overclock; it recharges when you slow down.</span></div>
      <div class="keyrow"><kbd>E / SPACE</kbd><span><b>Jack in.</b> Talk, read relays, browse vending machines, confront the tower.</span></div>
      <div class="keyrow"><kbd>R</kbd><span><b>Pulse scan.</b> Maps jacks within 18m and pings the nearest echo tape.</span></div>
      <div class="keyrow"><kbd>M / H</kbd><span><b>Map / manual.</b> This booklet opens with H.</span></div>
      <div class="keyrow"><kbd>/</kbd><span><b>Terminal.</b> Focus the prompt below, type <code>help</code>, then Esc to release. Tap the world to release focus on touch.</span></div>
      <div class="keyrow"><kbd>V</kbd><span><b>Versions.</b> Browse every version of the city with its summary, date and trigger; open any existing build or ask the daemon to rewrite the next one.</span></div>
      <div class="keyrow"><kbd>N</kbd><span><b>New run / debug wipe.</b> Destroys all local data (save, language, settings, auto-evolution state) in <code>localStorage</code> and starts a fresh run.</span></div>
      <p style="margin-top:9px"><b>On touch screens:</b> use the on-screen D-pad to run and watch for the <code>JACK</code> / <code>BLINK</code> / <code>WARP</code> / <code>SCAN</code> buttons; tap the glowing prompt to interact, and tap the command line to type.</p>
      <h3 style="margin-top:16px">TELEPORT, TWICE</h3>
      <p><b>BLINK — Q.</b> Short-range teleport up to 6 tiles in the direction you face. It phases straight through walls and water. Land anywhere walkable. 1.6s cooldown. The arrow beside BLINK in the footer shows your facing.</p>
      <p><b>WARP — T.</b> Long-range teleport between mapped jacks. Stand near a ◎ jack or pulse-scan it to map it, then press T and pick a destination. Warping is instant and free.</p>
    </div>
    <div class="manual-col">
      <h3>THE GRID</h3>
      <p><b>Carrier relays — ◈.</b> Five dead relays hold the city's carrier keys: SPIN, LANTERN, CONSENT, ROOT, TIDE. Jack a relay, lock its carrier wave twice in the cyan band, and the key is yours. A lock in the thin gold center is a <b>PERFECT</b> lock: +5c and +2 integrity each. All five wake Dead Air Tower.</p>
      <p><b>WHITEOUT — ☼.</b> Something is broadcasting from Static Yard. Find out what it wants at the Dead Air console once five relays are online.</p>
      <p><b>The Static — !.</b> Red ! fields in Static Yard drain Integrity while you stand in them. Step out, blink across, or sprint. If Integrity hits zero you reboot at your last jack and lose 15c. Elsewhere it slowly self-repairs.</p>
      <p><b>Echo tapes — ✦.</b> Ten memories are hidden around Vesper-9. Each pays 12c. Find all ten and a third ending unlocks at the tower. Some rooms have no doors.</p>
      <p><b>Rosen House — Sector 07.</b> A gated block in Drowned Docks, east of Pier 9 (gate ▤). Ask Juno Kade in Helix Spire for a referral once a carrier relay is humming, then step inside: Voigt-Kampff test, opera room, kipple room and a latched back room holding five residents of the old Rosen Association.</p>
      <h3 style="margin-top:16px">TERMINAL COMMANDS</h3>
      <p><code>help</code> · <code>scan</code> · <code>warp arcade</code> · <code>status</code> · <code>echoes</code> · <code>map</code> · <code>manual</code> · <code>versions</code> · <code>evolve [wish]</code> · <code>new</code> · <code>whoami</code> · <code>about</code> · <code>clear</code></p>
      <h3 style="margin-top:16px">CREDITS &amp; UPGRADES</h3>
      <p>Relays pay 25c, echoes 12c, side jobs 40c. Vending machines (▣) sell NANO-STIM (15c, +50 Integrity) and one permanent HARDEN SHELL per machine (40c, +25 max Integrity).</p>
    </div>
    <div class="manual-wide">
      <h3>GLYPH KEY</h3>
      <p><code>@</code> you · <code>◈</code> relay (pink = dark, amber = online) · <code>☼</code> Dead Air console · <code>◎</code> mapped jack · <code>○</code> unmapped jack · <code>▣</code> vending machine · <code>▤</code> Rosen gate / inner door · <code>✦</code> echo tape · <code>!</code> static hazard · <code>▚</code> cracked wall (blink through) · <code>≈</code> water · <code>♣</code> tree.</p>
      <p>Locals wear bright badge letters — amber for key contacts, violet for passing faces. Lettering printed on a roof is a sign, not a person. Box-drawing lines are buildings, roads and rails; shaded blocks are roofs and walls.</p>
      <h3>SELF-MODIFICATION</h3>
      <p>The mutation daemon listens on <code>POST /api/evolve</code> and writes each new build to <code>_v1/</code>, <code>_v2/</code>, … on this server. Press <b>V</b> (or the <b>EVO</b> chip) to browse every version and its details, open any existing build, or start a manual rewrite with your own directive. <b>Auto-evolve</b> is random and player-bound: some actions (relays, echoes, conversations, districts, side jobs, endings) can make the city ask a question; only if you accept does it rewrite itself. Cooldowns, pending questions and the AUTO toggle live in <code>localStorage</code>. Your save carries over.</p>
      <p>The daemon needs <code>node server.mjs</code> (OpenCode Go / DeepSeek on the server side). Opened as a plain file or static host, the city still plays, but EVO reports the daemon offline.</p>
    </div>
  </div>
  <div class="choices">${choiceBtn(0, 'CLOSE MANUAL', 'primary')}</div>`;
}
function manualBodyDe() {
  return `
  <div class="manual-grid">
    <div class="manual-col">
      <h3>DIE STADT BESPIELEN</h3>
      <div class="keyrow"><kbd>WASD / ↑↓←→</kbd><span><b>Laufen.</b> Richtung halten — Rook ist flott unterwegs.</span></div>
      <div class="keyrow"><kbd>SHIFT</kbd><span><b>Sprinten.</b> Beim Laufen halten. Kostet Overclock; regeneriert, sobald du langsamer wirst.</span></div>
      <div class="keyrow"><kbd>E / LEERTASTE</kbd><span><b>Jack in.</b> Reden, Relais prüfen, Automaten durchstöbern, den Turm herausfordern.</span></div>
      <div class="keyrow"><kbd>R</kbd><span><b>Pulsscan.</b> Kartiert Jacks im Umkreis von 18 m und pingt das nächste Echo-Band an.</span></div>
      <div class="keyrow"><kbd>M / H</kbd><span><b>Karte / Handbuch.</b> Dieses Heft öffnet mit H.</span></div>
      <div class="keyrow"><kbd>/</kbd><span><b>Terminal.</b> Fokussiert die Eingabe unten, tippe <code>help</code>, dann löst Esc den Fokus. Am Touchscreen tippst du in die Welt, um ihn zu lösen.</span></div>
      <div class="keyrow"><kbd>V</kbd><span><b>Versionen.</b> Durchstöbere jede Version der Stadt mit Zusammenfassung, Datum und Auslöser; öffne einen bestehenden Build oder bitte den Daemon um den nächsten Umbau.</span></div>
      <div class="keyrow"><kbd>N</kbd><span><b>Neuer Lauf / Debug-Wipe.</b> Löscht alle lokalen Daten (Spielstand, Sprache, Einstellungen, Auto-Evolve-Zustand) in <code>localStorage</code> und startet einen frischen Lauf.</span></div>
      <p style="margin-top:9px"><b>Auf Touchscreens:</b> Mit dem Steuerkreuz unten links läufst du; die Tasten <code>JACK</code> / <code>BLINK</code> / <code>WARP</code> / <code>SCAN</code> sind eingeblendet. Tippe auf den leuchtenden Hinweis, um zu interagieren, und auf die Befehlszeile, um zu tippen.</p>
      <h3 style="margin-top:16px">ZWEIMAL TELEPORTIEREN</h3>
      <p><b>BLINK — Q.</b> Kurzstrecken-Teleport bis zu 6 Kacheln in Blickrichtung. Durchquert Wände und Wasser. Lande nur auf begehbarem Grund. 1,6 s Abklingzeit. Der Pfeil neben BLINK unten zeigt deine Blickrichtung.</p>
      <p><b>WARP — T.</b> Fern-Teleport zwischen kartierten Jacks. Stell dich neben einen ◎-Jack (unmarkierte sind blasse ○) oder scanne ihn mit dem Puls, dann drück T und wähle ein Ziel. Warpen ist sofort und kostenlos.</p>
    </div>
    <div class="manual-col">
      <h3>DAS NETZ</h3>
      <p><b>Trägerrelais — ◈.</b> Fünf tote Relais hüten die Trägerschlüssel der Stadt: SPIN, LATERNE, KONSENS, WURZEL, FLUT. Klinke dich in ein Relais ein und triff die wandernde Trägerwelle zweimal im cyanfarbenen Band — dann gehört dir der Schlüssel. Ein Treffer im schmalen goldenen Zentrum zählt als <b>PERFECT</b>-Lock und bringt +5 c sowie +2 Integrität. Alle fünf Relais wecken den Dead-Air-Turm.</p>
      <p><b>WHITEOUT — ☼.</b> Etwas sendet aus dem Rauschhof. Finde am Dead-Air-Pult heraus, was es will, sobald fünf Relais online sind.</p>
      <p><b>Das Rauschen — !.</b> Rote !-Felder im Rauschhof zehren an deiner Integrität, solange du dich darin aufhältst. Geh raus, blink dich hindurch oder sprint. Bei null startest du an deinem letzten Jack neu und verlierst 15 c. Sonst repariert sich die Integrität langsam von selbst.</p>
      <p><b>Echo-Bänder — ✦.</b> Zehn Erinnerungen liegen in Vesper-9 versteckt. Jedes bringt 12 c. Finde alle zehn, dann schaltet sich am Turm ein drittes Ende frei. Manche Räume haben keine Tür.</p>
      <p><b>Rosen-Haus — Sektor 07.</b> Ein abgeriegelter Block in den Ersoffenen Docks, östlich von Pier 9 (Tor ▤). Lass dir von Juno Kade im Helix-Turm einen Schein ausstellen, sobald ein Trägerrelais brummt, und tritt ein: Voigt-Kampff-Test, Opernraum, Kipple-Raum und ein verriegelter Hinterraum mit fünf Bewohnern der alten Rosen-Vereinigung.</p>
      <h3 style="margin-top:16px">TERMINALBEFEHLE</h3>
      <p><code>help</code> · <code>scan</code> · <code>warp arkade</code> · <code>status</code> · <code>echoes</code> · <code>map</code> · <code>manual</code> · <code>versions</code> · <code>evolve [wunsch]</code> · <code>new</code> · <code>whoami</code> · <code>about</code> · <code>clear</code></p>
      <h3 style="margin-top:16px">CREDITS &amp; UPGRADES</h3>
      <p>Relais geben 25 c, Echos 12 c, Nebenjobs 40 c. Automaten (▣) verkaufen NANO-STIM (15 c, +50 Integrität) und je Automat einmal HARTE SCHALE (40 c, +25 max. Integrität).</p>
    </div>
    <div class="manual-wide">
      <h3>ZEICHENERKLÄRUNG</h3>
      <p><code>@</code> du · <code>◈</code> Relais (pink = dunkel, amber = online) · <code>☼</code> Dead-Air-Pult · <code>◎</code> kartierter Jack · <code>○</code> unkartierter Jack · <code>▣</code> Automat · <code>✦</code> Echo-Band · <code>!</code> Rauschfeld · <code>▚</code> rissige Wand (durchblinken) · <code>≈</code> Wasser · <code>♣</code> Baum.</p>
      <p>Einheimische tragen helle Buchstaben-Marken — bernsteinfarben für Schlüsselpersonen, violett für Passanten. Buchstaben auf einem Dach sind ein Schild, keine Person. Kastenlinien sind Gebäude, Straßen und Schienen; schattierte Blöcke sind Dächer und Wände.</p>
      <h3>SELBSTMODIFIKATION</h3>
      <p>Der Mutationsdaemon lauscht auf <code>POST /api/evolve</code> und schreibt jeden neuen Build als <code>_v1/</code>, <code>_v2/</code>, … auf diesem Server. Drück <b>V</b> (oder den <b>EVO</b>-Chip), um jede Version mit Details zu durchstöbern, einen bestehenden Build zu öffnen oder einen manuellen Umbau mit eigenem Wunsch zu starten. <b>Auto-Evolve</b> ist zufällig und an deine Aktionen gebunden: Relais, Echos, Gespräche, Bezirke, Nebenjobs oder Enden können die Stadt dazu bringen, eine Frage zu stellen; nur wenn du zustimmst, schreibt sie sich neu. Abklingzeiten, offene Fragen und der AUTO-Schalter liegen in <code>localStorage</code>. Dein Spielstand wandert mit.</p>
      <p>Der Daemon braucht <code>node server.mjs</code> (OpenCode Go / DeepSeek auf der Serverseite). Als lose Datei oder auf reinem Static-Hosting bleibt die Stadt spielbar, aber EVO meldet den Daemon offline.</p>
    </div>
  </div>
  <div class="choices">${choiceBtn(0, 'HANDBUCH SCHLIESSEN', 'primary')}</div>`;
}
function openManual() {
  const body = LANG === 'de' ? manualBodyDe() : manualBodyEn();
  openOverlay({ type:'manual', html: modalShell('/usr/share/doc/halflight/manual.txt', T('FIELD MANUAL · v0.9.3', 'HANDBUCH · v0.9.3'), body), handlers:[closeOverlay], ariaLabel:T('Field manual', 'Handbuch') });
}

function openMap() {
  if (mode !== 'play') return;
  const disc = Object.values(S.nodes).filter(Boolean).length;
  const body = `<div class="map-big-wrap">${buildMapSvg(true)}</div>
  <div class="map-big-legend">
    <span><b style="color:var(--hot)">@</b> ${L('YOU', 'DU')}</span>
    <span><b class="cyan">◎</b> ${L('MAPPED JACK', 'KARTIERTER JACK')}</span>
    <span><b class="amber">◈</b> ${L('LIVE RELAY', 'AKTIVES RELAIS')}</span>
    <span><b class="hot">◌</b> ${L('ACTIVE THREAD', 'AKTIVE SPUR')}</span>
    <span><b style="color:var(--yellow)">◌</b> ${L('SIDE JOB', 'NEBENJOB')}</span>
  </div>
  <div class="dlg-note">${L(`${disc} of ${NODES.length} jacks mapped. Relay sites stay unmarked until you switch them on; unmapped jacks stay dark. Schematic only — the alleys are narrower in person.`, `${disc} von ${NODES.length} Jacks kartiert. Relaisstellen bleiben unmarkiert, bis du sie einschaltest; unkartierte Jacks bleiben dunkel. Nur ein Schema – die Gassen sind in echt enger.`)}</div>
  <div class="choices">${choiceBtn(0, L('CLOSE MAP', 'KARTE SCHLIESSEN'), 'primary')}</div>`;
  openOverlay({ type:'map', html: modalShell('/dev/vesper/city.schema', L('CITY SCHEMATIC · 220×112 TILES', 'STADTSCHEMA · 220×112 KACHELN'), body), handlers:[closeOverlay], ariaLabel:L('City schematic map', 'Stadtkarte') });
}

function showWarp() {
  if (mode !== 'play' || overlay) return;
  const p = S.player, known = NODES.filter(n => S.nodes[n.id]);
  const handlers = []; let rows = '', i = 0, firstOther = null;
  for (const n of known) {
    const here = n.x === p.x && n.y === p.y;
    const d = DISTRICT[n.district];
    const meters = Math.round(Math.hypot(n.x - p.x, n.y - p.y));
    const idx = i;
    rows += `<button type="button" class="warp-btn ${here ? 'here' : ''}" data-choice="${i}" role="listitem">
      <span class="w-glyph">◎</span>
      <span class="w-main"><span class="w-name">${esc(nodeName(n))}${here ? L(' · YOU ARE HERE', ' · DU BIST HIER') : ''}</span><span class="w-sub">${d.sector} ${esc(dName(d))} · ${esc(nodeDesc(n))}</span></span>
      <span class="w-dist">${here ? L('HERE', 'HIER') : meters + ' m'}</span><span class="w-arrow">▸</span>
    </button>`;
    if (!here && firstOther === null) firstOther = idx;
    handlers.push(() => {
      if (here) { closeOverlay(); addLogL('NET', 'You are already standing on that jack.', 'Du stehst bereits auf diesem Jack.'); Sound.blip(330, .03); return; }
      closeOverlay(); warpTo(n.id);
    });
    i++;
  }
  handlers.push(closeOverlay);
  rows += choiceBtn(i, L('CLOSE UPLINK', 'UPLINK SCHLIESSEN'));
  const body = `<div class="warp-intro"><span>UPLINK <b>${L('READY', 'BEREIT')}</b></span><span><b>${known.length}</b> / ${NODES.length} ${L('JACKS MAPPED', 'JACKS KARTIERT')}</span><span>${L('LOCAL BLINK', 'LOKALER BLINK')}: <b>${blinkCD > 0 ? L('COOLING', 'KÜHLT') : L('Q READY', 'Q BEREIT')}</b></span></div>
    <div class="warp-list" role="list">${rows}</div>
    <div class="warp-foot"><span>${L('Warping is instant and free.', 'Warpen ist sofort und kostenlos.')}</span><span>${L('↑↓ select · ENTER warp · T / ESC close', '↑↓ wählen · ENTER warpen · T / ESC schließen')}</span></div>`;
  openOverlay({ type:'warp', html: modalShell('warp://net', L('MAPPED JACKS · CARRIER LINK', 'KARTIERTE JACKS · TRÄGERLINK'), body), handlers, ariaLabel:L('Warp network', 'Warp-Netzwerk') });
  if (overlay && firstOther !== null) {
    const target = el.overlayCard.querySelectorAll('.warp-btn')[firstOther];
    if (target) target.focus({ preventScroll:true });
  }
  Sound.blip(620, .035);
}

function openVending(id, flash = '', flashCls = '') {
  const v = VEND[id]; if (!v) return;
  const hasShell = !!S.shell[id];
  const flashHtml = flash ? `<div class="dlg-note ${flashCls}">${esc(flash)}</div>` : '';
  const body = `<div class="dlg">
    <pre class="portrait p-vend" aria-hidden="true">${PORTRAITS.vend}</pre>
    <div class="dlg-main">
      <div class="dlg-kicker">${L('AUTOMATON', 'AUTOMAT')} · ${esc(tx(v.name))}</div>
      <h2 class="dlg-name">COOL BLUE</h2>
      <div class="dlg-role">${L('cold cans · nano-stims · questionable jingles', 'kalte Dosen · Nano-Stims · fragwürdige Jingles')}</div>
      <div class="dlg-text"><p>${L('Stale air, cold cans, a faint smell of ozone. The machine hums the first four notes of a jingle it was never licensed to use.', 'Abgestandene Luft, kalte Dosen, ein Hauch Ozon. Der Automat summt die ersten vier Töne eines Jingles, für das er nie eine Lizenz hatte.')}</p>
      <p class="dim">${L('Your credits', 'Dein Guthaben')}: <span class="amber">¤${S.credits}</span> · ${L('Integrity', 'Integrität')}: <span class="amber">${Math.round(S.integrity)}/${S.maxIntegrity}</span></p></div>
      ${flashHtml}
      <div class="choices">
        ${choiceBtn(0, L('NANO-STIM · 15c · RESTORE 50 INTEGRITY', 'NANO-STIM · 15c · +50 INTEGRITÄT'), 'primary')}
        ${choiceBtn(1, hasShell ? L('HARDEN SHELL · INSTALLED', 'HARTE SCHALE · INSTALLIERT') : L('HARDEN SHELL · 40c · +25 MAX INTEGRITY', 'HARTE SCHALE · 40c · +25 MAX. INTEGRITÄT'), '', hasShell)}
        ${choiceBtn(2, L('LEAVE THE MACHINE ALONE', 'AUTOMAT IN RUHE LASSEN'))}
      </div>
    </div></div>`;
  openOverlay({ type:'vending', html: modalShell('vend://' + v.id, L('COOL BLUE VENDING · 24H', 'COOL BLUE AUTOMAT · 24H'), body), handlers:[() => buyStim(id), () => buyShell(id), closeOverlay], ariaLabel:tx(v.name) + ' ' + L('vending machine', 'Verkaufsautomat') });
}
function buyStim(id) {
  if (S.credits < 15) { Sound.error(); openVending(id, L('INSUFFICIENT CREDITS — this machine does not do IOUs.', 'ZU WENIG CREDITS — dieser Automat gibt keine Kredite.'), 'bad'); return; }
  if (S.integrity >= S.maxIntegrity - .5) { Sound.error(); openVending(id, L('Integrity already nominal, rook. Try the shell upgrade if you want to feel something.', 'Deine Integrität ist schon voll, Rook. Probier die härtere Schale, wenn du etwas spüren willst.'), ''); return; }
  S.credits -= 15; S.integrity = Math.min(S.maxIntegrity, S.integrity + 50);
  Sound.buy();
  addLogL('SHOP', `Nano-stim installed. Integrity <strong>${Math.round(S.integrity)}/${S.maxIntegrity}</strong>. <strong>-15c</strong>`, `Nano-Stim injiziert. Integrität <strong>${Math.round(S.integrity)}/${S.maxIntegrity}</strong>. <strong>-15c</strong>`);
  saveGame();
  openVending(id, L('NANO-STIM INSTALLED. You feel roughly 4% less haunted.', 'NANO-STIM INJIZIERT. Du fühlst dich ungefähr 4 % weniger heimgesucht.'), 'good');
}
function buyShell(id) {
  if (S.shell[id]) return;
  if (S.credits < 40) { Sound.error(); openVending(id, L('INSUFFICIENT CREDITS — the shell upgrade costs 40c.', 'ZU WENIG CREDITS — die härtere Schale kostet 40c.'), 'bad'); return; }
  S.credits -= 40; S.shell[id] = true; S.maxIntegrity += 25; S.integrity = Math.min(S.maxIntegrity, S.integrity + 25);
  Sound.relay(); saveDirty = true;
  addLogL('SHOP', `Harden shell installed. Max integrity <strong>${S.maxIntegrity}</strong>. <strong>-40c</strong>`, `Harte Schale installiert. Max. Integrität <strong>${S.maxIntegrity}</strong>. <strong>-40c</strong>`);
  saveGame();
  openVending(id, L('HARDEN SHELL INSTALLED. Your ribs now come with a warranty.', 'HARTE SCHALE INSTALLIERT. Deine Rippen haben jetzt Garantie.'), 'good');
}

function openEchoModal(e, idx, count) {
  const value = e.value || 12, storm = value > 12;
  const body = modalShell(`echo://tape-${pad2(idx)}`, L('MAGNETIC ARCHIVE · RECOVERED', 'MAGNETBANDARCHIV · GEBORGEN'), `<div class="dlg">
    <pre class="portrait p-white" aria-hidden="true">${PORTRAITS.tape}</pre>
    <div class="dlg-main">
      <div class="dlg-kicker">${L('ECHO TAPE', 'ECHO-BAND')} ${pad2(idx)} / 10 · ${dName(DISTRICT[e.district])}</div>
      <h2 class="dlg-name">${esc(echoTitle(e))}</h2>
      <div class="dlg-role">${storm ? L(`recovered memory · storm cache · archive +${value}c`, `gefundene Erinnerung · Sturm-Cache · Archiv +${value}c`) : L('recovered memory · archive +12c', 'gefundene Erinnerung · Archiv +12c')}</div>
      <div class="dlg-text"><p>${echoText(e)}</p></div>
      ${storm ? `<div class="dlg-note amber">${L('Storm cache — triple payout for crossing the static belt.', 'Sturm-Cache – dreifache Belohnung für den Weg durch den Rauschgürtel.')}</div>` : ''}
      ${count >= 10 ? `<div class="dlg-note amber">${L('ALL TEN TAPES RECOVERED — something at Dead Air Tower is listening for them.', 'ALLE ZEHN BÄNDER GEBORGEN — etwas im Dead-Air-Turm hört ihnen zu.')}</div>` : ''}
      <div class="choices">${choiceBtn(0, count >= 10 ? L('ARCHIVE TAPE · ALL TEN', 'BAND ARCHIVIEREN · ALLE ZEHN') : L('ARCHIVE TAPE', 'BAND ARCHIVIEREN'), 'primary')}</div>
    </div></div>`);
  openOverlay({ type:'echo', html: body, handlers:[closeOverlay], ariaLabel:L('Echo tape ', 'Echo-Band ') + echoTitle(e) });
}
function collectEchoAt(x, y) {
  if (overlay) return;
  const e = ECHOES.find(e => e.x === x && e.y === y);
  if (!e || S.echoes[e.id]) return;
  const value = e.value || 12;
  S.echoes[e.id] = true; S.credits += value;
  const count = echoCount(), idx = ECHOES.indexOf(e) + 1;
  Sound.echo(); triggerGlitch(160);
  addLogL('ECHO', `Echo tape <strong>${pad2(idx)}/10</strong> archived — "${esc(txL(e.title, 'en'))}". <strong>+${value}c</strong>`, `Echo-Band <strong>${pad2(idx)}/10</strong> archiviert — „${esc(txL(e.title, 'de'))}“. <strong>+${value}c</strong>`);
  if (count >= 10) addLogL('ECHO', 'All ten tapes recovered. Something at the tower is listening for them.', 'Alle zehn Bänder geborgen. Etwas am Turm hört ihnen zu.');
  saveDirty = true; renderMaps(); syncHud();
  evoEmit('echo', { id: e.id, count });
  openEchoModal(e, idx, count);
  showSignalArt('interact-echo');
  maybeAutoEvolve('echo', { id: e.id, count });
}


/* =========================================================================
   14 · PEOPLE, PORTRAITS & STORY DIALOGUE
   ========================================================================= */
function openDialogue(opts) {
  const choices = opts.choices || [];
  const handlers = choices.map(c => c.disabled ? null : () => { if (c.action) c.action(); });
  const btns = choices.map((c, i) => choiceBtn(i, c.label, c.cls || '', !!c.disabled)).join('');
  const html = modalShell(opts.path || 'dlg://comm', L('ESC TO CLOSE', 'ESC SCHLIESSEN'), `<div class="dlg">
    <pre class="portrait ${opts.portraitCls || ''}" aria-hidden="true">${opts.art || ''}</pre>
    <div class="dlg-main">
      <div class="dlg-kicker">${opts.kicker || ''}</div>
      <h2 class="dlg-name">${opts.name || ''}</h2>
      <div class="dlg-role">${opts.role || ''}</div>
      <div class="dlg-text">${opts.body || ''}</div>
      ${opts.note ? `<div class="dlg-note ${opts.noteCls || ''}">${opts.note}</div>` : ''}
      <div class="choices">${btns}</div>
    </div></div>`);
  openOverlay({ type:'dialogue', html, handlers, ariaLabel:(opts.name || 'Dialog') + L(' dialogue', '-Dialog') });
  evoEmit('dialogue', { name: opts.name || '' });
  if (!String(opts.path || '').startsWith('side://')) maybeAutoEvolve('dialogue', { name: opts.name || '', path: opts.path || '' });
}

function talkTo(id) {
  const npc = NPCS[id]; if (!npc) return;
  if (npc.kind === 'amb') {
    const c = talkCounts[id] || 0; talkCounts[id] = c + 1;
    const pair = npc.lines[c % npc.lines.length];
    const npcEn = esc(txL(npc.name, 'en')), npcDe = esc(txL(npc.name, 'de'));
    addLogL('SAY', `<strong>${npcEn}</strong>: "${esc(pair.en)}"`, `<strong>${npcDe}</strong>: „${esc(pair.de)}“`);
    showToast(`${npcEn} // "${esc(pair.en)}"`, '', 3800, `${npcDe} // „${esc(pair.de)}“`);
    Sound.talk(); Sound.talk();
    return;
  }
  Sound.interact();
  switch (id) {
    case 'mama': return talkMama();
    case 'juno': return talkJuno();
    case 'moss': return talkMoss();
    case 'k0': return talkK0();
    case 'zero': return talkZero();
    case 'rachael': return talkRachael();
    case 'luba': return talkLuba();
    case 'eldon': return talkEldon();
    case 'isidore': return talkIsidore();
    case 'pris': return talkPris();
  }
}

const MAMA_CHOICES = () => ([
  { label: L('TAKE THE PACKET', 'DAS PAKET NEHMEN'), cls:'primary', action: acceptSide },
  { label: L('JUST PASSING THROUGH', 'NUR AUF DER DURCHREISE'), action: closeOverlay },
]);
function talkMama() {
  const npc = NPCS.mama, all = activeRelayCount() >= 5, keysLeft = relayKeys(RELAYS.filter(r => !S.relays[r.id]));
  const role = esc(npcRole(npc));
  if (!S.flags.metMama) {
    S.flags.metMama = true; saveDirty = true;
    const body = LANG === 'de' ? `<p class="big">„Du bist der Kurier mit dem analogen Rig. Gut. Ich kann dich bis hierher denken hören.“</p>
      <p>Vor drei Nächten sind in ganz Vesper-9 auf einmal alle Relais ausgefallen. Kein Stromausfall – jemand mit Root-Zugriff hat sie absichtlich abgeschaltet und die Stadt mit Notlügen weiterlaufen lassen.</p>
      <p>Wenn du Antworten willst, frag nicht den Bürgermeister, sondern hol dir die Trägerschlüssel aus den Relais. Fünf Schlüssel, ein Sendeturm. Rate, welcher.</p>
      <p>${S.relays.capsule ? 'Spin City hast du schon aufgeweckt. Gut. Der Rest wartet: Helix-Turm, Glasgärten, Ersoffene Docks. Mein Radio-Kiosk östlich von hier ist ein leichtes zweites Ziel.' : 'Fang mit dem Waschsalon in der Kapselzeile an. Er ist das einzige Relais, das niemand gesichert hat.'}</p>
      <p>Noch was. Ich habe eine warme Mahlzeit für einen alten Freund an Pier 9 eingepackt. K-0. Herz aus Blech, Gedächtnis wie ein Sieb. Bring sie ihm, dann ist es dir was wert.</p>` : `<p class="big">"You're the courier with the analog rig. Good. I can hear you thinking from here."</p>
      <p>Three nights ago every relay in Vesper-9 went quiet at once. Not a blackout — a lockout. Somebody with root access pulled the plug and left the city humming on backup lies.</p>
      <p>If you want answers, stop asking the mayor and start pulling carrier keys out of the relays. Five keys, one broadcast tower. Guess which tower.</p>
      <p>${S.relays.capsule ? 'You already woke Spin City. Good. The rest are waiting: Helix Spire, Glass Gardens, Drowned Docks. My radio kiosk east of here is an easy second.' : 'Start with the laundromat in Capsule Row. It\'s the only one nobody bothered to lock.'}</p>
      <p>One more thing. I packed a hot meal for an old friend at Pier 9. K-0. Tin heart, terrible memory. Carry it and I\'ll make it worth your credits.</p>`;
    openDialogue({ path:'comms://mama_volt', kicker:L('ENCRYPTED SHORTWAVE · CH 03', 'VERSCHLÜSSELTER KURZWELLENFUNK · KANAL 03'), name:npcName(npc), role, portraitCls:'p-mama', art:PORTRAITS.mama, body,
      note:L(`Carrier keys recovered: <span class="amber">${activeRelayCount()}/5</span>${keysLeft ? ' · still dark: ' + keysLeft : ''}`, `Geborgene Trägerschlüssel: <span class="amber">${activeRelayCount()}/5</span>${keysLeft ? ' · noch dunkel: ' + keysLeft : ''}`),
      choices:MAMA_CHOICES() });
    return;
  }
  if (S.flags.side === 0) {
    const body = LANG === 'de'
      ? `<p class="big">„Hast du es dir mit der Nudeltour anders überlegt?“</p><p>K-0 ist an Pier 9, Ersoffene Docks. Ein langer Blechmann mit Angel und ohne Smalltalk. Das Paket ist noch warm – ich hab's unter der Thekenlampe gelassen.</p>`
      : `<p class="big">"Changed your mind about the noodle run?"</p><p>K-0 is at Pier 9, Drowned Docks. Tall tin one with a fishing rod and no small talk. The packet is still warm — I kept it under the counter lamp.</p>`;
    openDialogue({ path:'comms://mama_volt', kicker:L('SIDE JOB · HOT DELIVERY', 'NEBENJOB · HEISSE LIEFERUNG'), name:npcName(npc), role, portraitCls:'p-mama', art:PORTRAITS.mama, body, choices:MAMA_CHOICES() });
    return;
  }
  if (S.flags.side === 1) {
    const tail = all
      ? (S.flags.ended ? L('You already made your broadcast, rook. Go on. The city\'s yours.', 'Du hast deine Sendung schon gemacht, Rook. Lauf. Die Stadt gehört dir.') : L('All five keys live. Tower\'s waiting — go make some noise.', 'Alle fünf Schlüssel sind aktiv. Der Turm wartet – mach Lärm.'))
      : L('Relays still dark: ' + keysLeft + '.', 'Noch dunkle Relais: ' + keysLeft + '.');
    const body = LANG === 'de'
      ? `<p class="big">„Pier 9. Ersoffene Docks.“</p><p>K-0 ist der lange Blechmann mit der Angel. Lass das Essen nicht kalt werden. Und schüttel die Dose nicht – sie hatte eine lange Nacht.</p><p class="dim">${tail}</p>`
      : `<p class="big">"Pier 9. Drowned Docks."</p><p>K-0's the tall tin one with the fishing rod. Don't let the Static get it cold. And don't shake the box — it's had a long night.</p><p class="dim">${tail}</p>`;
    openDialogue({ path:'comms://mama_volt', kicker:L('SIDE JOB · HOT DELIVERY', 'NEBENJOB · HEISSE LIEFERUNG'), name:npcName(npc), role, portraitCls:'p-mama', art:PORTRAITS.mama, body, choices:[{ label:L('ON MY WAY', 'UNTERWEGS'), cls:'primary', action: closeOverlay }] });
    return;
  }
  let body;
  if (LANG === 'de') {
    if (all && S.flags.ended) body = `<p class="big">„Sieh dich an. Live auf Sendung und so.“</p><p>K-0 hat das Paket. Sag mir nicht, ob er geweint hat – er ist ein Synth, er brennt durch. Die Stadt steht noch. Das war mehr, als ich wetten wollte.</p>`;
    else if (all) body = `<p class="big">„Alle fünf Schlüssel leben. Ich kann den Turm bis hierher atmen hören.“</p><p>K-0 hat das Paket. Sag mir nicht, ob er geweint hat – er ist ein Synth, er brennt durch.</p><p>Dead-Air-Turm, Rauschhof. Was auch immer da oben WHITEOUT trägt, es wartet auf jemanden, der laut genug ist, um sich zu streiten.</p>`;
    else body = `<p class="big">„K-0 hat's? Gut.“</p><p>Sag mir nicht, ob er geweint hat. Er ist ein Synth; er brennt durch.</p><p class="dim">Noch dunkel: <span class="amber">${keysLeft}</span>. Die Schlüssel heißen SPIN, LATERNE, KONSENS, WURZEL, FLUT – einer pro Relais. Alle fünf wecken den Turm.</p>`;
  } else {
    if (all && S.flags.ended) body = `<p class="big">"Look at you. Broadcast live and everything."</p><p>K-0 got the packet. Don't tell me if he cried — he's a synth, he'll short out. The city's still standing. That's more than I bet on.</p>`;
    else if (all) body = `<p class="big">"All five keys live. I can hear the tower breathing from here."</p><p>K-0 got the packet. Don't tell me if he cried — he's a synth, he'll short out.</p><p>Dead Air Tower, Static Yard. Whatever's wearing WHITEOUT up there, it's been waiting for someone loud enough to argue with.</p>`;
    else body = `<p class="big">"K-0 got it? Good."</p><p>Don't tell me if he cried. He's a synth; he'll short out.</p><p class="dim">Relays still dark: <span class="amber">${keysLeft}</span>. The keys are SPIN, LANTERN, CONSENT, ROOT, TIDE — one per relay. All five wake the tower.</p>`;
  }
  openDialogue({ path:'comms://mama_volt', kicker:L('FIXER · NIGHT BAZAAR', 'FIXERIN · NACHTBASAR'), name:npcName(npc), role, portraitCls:'p-mama', art:PORTRAITS.mama, body, choices:[{ label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
}
function acceptSide() {
  if (S.flags.side === 0) { S.flags.side = 1; saveDirty = true; addLogL('JOB', `Hot delivery — carry Mama's sealed packet to <strong>K-0</strong> at Pier 9, Drowned Docks.`, `Heiße Lieferung — bring Mama Volts versiegeltes Paket zu <strong>K-0</strong> an Pier 9 in den Ersoffenen Docks.`); }
  Sound.blip(660, .035); saveGame(); syncHud();
  const body = LANG === 'de'
    ? `<p class="big">„Es ist noch warm. Nicht schütteln. Frag nicht, was drin ist.“</p><p class="dim">Sie schiebt eine versiegelte, fettfleckige Nudelbox über den Tresen. Sie ist schwerer, als Nudeln je sein dürften.</p>`
    : `<p class="big">"It's still warm. Don't shake it. Don't ask what's in it."</p><p class="dim">She slides a sealed, grease-spotted noodle box across the counter. It is heavier than noodles have any right to be.</p>`;
  openDialogue({ path:'side://hot_delivery', kicker:L('SIDE JOB ACCEPTED · HOT DELIVERY', 'NEBENJOB ANGENOMMEN · HEISSE LIEFERUNG'), name:npcName(NPCS.mama), role:npcRole(NPCS.mama), portraitCls:'p-mama', art:PORTRAITS.mama, body,
    note:L('Objective: deliver the packet to <span class="amber">K-0</span> at Pier 9, Drowned Docks.', 'Ziel: Bring das Paket zu <span class="amber">K-0</span> an Pier 9 in den Ersoffenen Docks.'),
    choices:[{ label:L('TAKE THE PACKET', 'PAKET NEHMEN'), cls:'primary', action: closeOverlay }] });
  evoEmit('sideAccepted', {});
}

function talkJuno() {
  const npc = NPCS.juno, role = esc(npcRole(npc));
  const body = LANG === 'de' ? `<p class="big">„Du läufst wie jemand, der seit dem Relaisausfall nicht geschlafen hat.“</p>
    <p>Ich habe das Wartungshandbuch für die Trägerrelais geschrieben. Dann fand ich ein zweites Handbuch. <span class="hot">WHITEOUT</span>: ein stadtweiter Gedächtnis-Patch. Wenn das Netz flackerte, fiel es nicht aus. Es redigierte.</p>
    <p>Helix wollte eine saubere Skyline. Das Rauschen war billiger als Abriss. Jetzt ist es frei. Es frisst zuerst die Ränder – Waschsalons, Nachtmärkte, die Teile einer Stadt, die auf Fotos schlecht aussehen.</p>
    <p>Wenn du auf den Dead-Air-Turm steigst, brauchst du alle fünf Trägerschlüssel. Das Relais der Spitze steht auf dem Platz südlich von hier. Dreh an seiner Welle – vorsichtig. Es gehorcht noch alten Root-Zugangsdaten.</p>` : `<p class="big">"You walk like someone who hasn't slept since the relays went dark."</p>
    <p>I wrote the maintenance manual for the carrier relays. Then I found a second manual. <span class="hot">WHITEOUT</span>: a city-wide memory patch. When the grid flickered, it wasn't failing. It was editing.</p>
    <p>Helix wanted a clean skyline. The Static was cheaper than demolition. Now it's loose. It eats the edges first — laundromats, night markets, the parts of a city that don't photograph well.</p>
    <p>If you're going up Dead Air Tower, you'll need all five carrier keys. The Spire relay is on the plaza south of here. Twist its wave gently — it still answers to old root credentials.</p>`;
  openDialogue({ path:'comms://juno_kade', kicker:L('UNPAID LEAVE · HELIX SPIRE', 'UNBEZAHLTER URLAUB · HELIX-TURM'), name:npcName(npc), role, portraitCls:'p-juno', art:PORTRAITS.juno, body,
    choices:[
      { label:L('ASK: WHY HELP ME?', 'FRAGEN: WARUM HILFST DU MIR?'), action: junoWhy },
      { label:L('ASK ABOUT THE ROSEN HOUSE', 'NACH DEM ROSEN-HAUS FRAGEN'), action: talkJunoRosen },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function talkJunoRosen() {
  const rf = rosenFlags();
  if (rf.pass) {
    const bodyEn = `<p class="big">"The old Rosen House, east of Pier 9 in the Drowned Docks. The gate is marked ▤."</p><p>Show them my chit. They still owe me a favour — and tell Rachael the owl is looking tired.</p>`;
    const bodyDe = `<p class="big">„Das alte Rosen-Haus, östlich von Pier 9 in den Ersoffenen Docks. Das Tor ist mit ▤ markiert.“</p><p>Zeig ihnen meinen Schein. Sie schulden mir noch einen Gefallen — und sag Rachael, die Eule sieht müde aus.</p>`;
    openDialogue({ path:'comms://juno_kade', kicker:L('ROSEN HOUSE · REFERRAL', 'ROSEN-HAUS · SCHEIN'), name:npcName(NPCS.juno), role:esc(npcRole(NPCS.juno)), portraitCls:'p-juno', art:PORTRAITS.juno, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('THANKS', 'DANKE'), cls:'primary', action: closeOverlay }] });
    return;
  }
  if (activeRelayCount() < 1) {
    const bodyEn = `<p class="big">"Rosen House? Not yet."</p><p>Wake a carrier relay first. The people behind that gate only listen to someone with a little current behind them. Come back when the grid hums.</p>`;
    const bodyDe = `<p class="big">„Rosen-Haus? Noch nicht.“</p><p>Weck zuerst ein Trägerrelais. Die Leute hinter diesem Tor lassen nur jemanden herein, der schon ein Relais aktiviert hat. Komm wieder, wenn das Netz brummt.</p>`;
    openDialogue({ path:'comms://juno_kade', kicker:L('ROSEN HOUSE · NOT YET', 'ROSEN-HAUS · NOCH NICHT'), name:npcName(NPCS.juno), role:esc(npcRole(NPCS.juno)), portraitCls:'p-juno', art:PORTRAITS.juno, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('BACK', 'ZURÜCK'), action: talkTo.bind(null, 'juno') }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  rf.pass = true; saveGame(); renderMaps();
  addLogL('ROSE', 'Referral received — Rosen House gate is in <strong>Drowned Docks</strong>, east of Pier 9 (▤).',
                   'Schein erhalten — das Tor zum Rosen-Haus steht in den <strong>Ersoffenen Docks</strong>, östlich von Pier 9 (▤).');
  showToastL('ROSEN HOUSE REFERRAL // DROWNED DOCKS', 'SCHEIN FÜRS ROSEN-HAUS // ERSOFFENE DOCKS', 'good', 3400);
  const bodyEn = `<p class="big">"The old Rosen House. The original empathy clinic, before Meridian bought the skyline."</p>
    <p>It still stands two blocks east of Pier 9, behind a sealed gate marked <span class="cyan">▤</span>. They still run the old Voigt-Kampff tests for anyone with a referral. Here — my chit.</p>
    <p class="dim">Rachael runs the test room on the left. Luba sings on the right. Isidore sweeps the back hall. Don't feed the owl.</p>`;
  const bodyDe = `<p class="big">„Das alte Rosen-Haus. Die ursprüngliche Empathie-Klinik, bevor Meridian die Skyline aufgekauft hat.“</p>
    <p>Es steht noch zwei Blocks östlich von Pier 9, hinter einem versiegelten Tor mit der Markierung <span class="cyan">▤</span>. Für alle mit Schein führen sie noch die alten Voigt-Kampff-Tests durch. Hier, mein Schein.</p>
    <p class="dim">Rachael leitet den Testraum links. Luba singt rechts. Isidore fegt den hinteren Flur. Und fütter bloß nicht die Eule.</p>`;
  openDialogue({ path:'comms://juno_kade', kicker:L('ROSEN HOUSE · REFERRAL', 'ROSEN-HAUS · SCHEIN'), name:npcName(NPCS.juno), role:esc(npcRole(NPCS.juno)), portraitCls:'p-juno', art:PORTRAITS.juno, body: LANG === 'de' ? bodyDe : bodyEn,
    note:L('Gate: Drowned Docks, east of Pier 9 (▤ at grid 184,61).', 'Tor: Ersoffene Docks, östlich von Pier 9 (▤ bei 184,61).'),
    choices:[{ label:L('TAKE THE CHIT', 'CHIT ANNEHMEN'), cls:'primary', action: closeOverlay }] });
}
function interactRosenGate() {
  const rf = rosenFlags();
  if (rf.open) return;
  if (!rf.pass) {
    const bodyEn = `<p class="big">A brass plate under the neon: <span class="amber">ROSEN ASSOCIATION — EMPATHY IS A LICENCE.</span></p><p>The gate does not move for strangers. Juno Kade at Helix Spire can write you a referral once a carrier relay is humming.</p>`;
    const bodyDe = `<p class="big">Unter dem Neon sitzt ein Messingschild: <span class="amber">ROSEN-VEREINIGUNG — EMPATHIE IST EINE LIZENZ.</span></p><p>Für Fremde bewegt sich das Tor keinen Millimeter. Juno Kade im Helix-Turm schreibt dir einen Schein, sobald ein Trägerrelais brummt.</p>`;
    openDialogue({ path:'rosen://gate', kicker:L('SEALED GATE · DROWNED DOCKS', 'VERSIEGELTES TOR · ERSOFFENE DOCKS'), name:L('ROSEN HOUSE GATE', 'TOR DES ROSEN-HAUSES'), role:L('Sector 07 · Rosen House', 'Sektor 07 · Rosen-Haus'), body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  rf.open = true; saveGame(); syncRosenWorldFlags(); renderWorld(); syncHud(); renderMaps(); updatePrompt();
  Sound.relay(); addLogL('ROSE', 'Rosen House gate unlocked. Welcome to <strong>Sector 07</strong>.', 'Tor zum Rosen-Haus entriegelt. Willkommen in <strong>Sektor 07</strong>.');
  showToastL('ROSEN HOUSE OPEN // SECTOR 07', 'ROSEN-HAUS OFFEN // SEKTOR 07', 'good', 2600);
}
function interactRosenDoor() {
  const rf = rosenFlags();
  if (rf.prisOpen) return;
  if (!rf.isidore) {
    const bodyEn = `<p class="big">A narrow door with a fresh latch. Someone inside is breathing very quietly.</p><p>Isidore in the kipple room knows how the latch works.</p>`;
    const bodyDe = `<p class="big">Eine schmale Tür mit einem frischen Riegel. Drinnen atmet jemand sehr leise.</p><p>Isidore im Kipple-Raum weiß, wie der Riegel aufgeht.</p>`;
    openDialogue({ path:'rosen://back_room', kicker:L('SEALED ROOM · ROSEN HOUSE', 'VERSIEGELTER RAUM · ROSEN-HAUS'), name:L("PRIS'S ROOM", 'PRIS’ RAUM'), role:L('Rosen House · back hall', 'Rosen-Haus · hinterer Flur'), body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  rf.prisOpen = true; saveGame(); syncRosenWorldFlags(); renderWorld(); syncHud(); renderMaps(); updatePrompt();
  Sound.blip(640, .05); addLogL('ROSE', 'The back-room latch clicks open.', 'Der Riegel des Hinterraums klickt auf.');
  showToastL('BACK ROOM OPEN // PRIS', 'HINTERRAUM OFFEN // PRIS', 'good', 2400);
}
function talkEldon() {
  const rf = rosenFlags();
  if (!rf.eldon) {
    rf.eldon = true; saveDirty = true;
    addLogL('ROSE', 'Eldon Rosen received you at the Rosen Association.', 'Eldon Rosen hat dich in der Rosen-Vereinigung empfangen.');
  }
  const bodyEn = `<p class="big">"You're a long way from the laundromat, courier."</p>
    <p>Yes, this is the old Rosen House. The Association used to test whether people were human before the city outsourced the job to paperwork. Now we mostly keep the lights on and the owl fed.</p>
    <p>Rachael runs the Voigt-Kampff room on the left. Luba is warming up her aria on the right. Down the hall, Isidore sweeps up kipple and pretends he's not hiding someone in the back room.</p>
    <p class="dim">If you're here for answers, start with Rachael. Or ask me how the empathy test works.</p>`;
  const bodyDe = `<p class="big">„Du bist ganz schön weit weg von der Wäscherei, Kurier.“</p>
    <p>Ja, das ist das alte Rosen-Haus. Früher hat die Vereinigung hier geprüft, ob jemand noch ein Mensch ist, bevor die Stadt diese Aufgabe an die Bürokratie abgegeben hat. Heute halten wir vor allem den Laden am Laufen und die Eule bei Laune.</p>
    <p>Rachael leitet den Voigt-Kampff-Raum links. Luba stimmt sich rechts auf ihre Arie ein. Hinten im Flur fegt Isidore Kipple zusammen und tut so, als würde er niemanden im Hinterzimmer verstecken.</p>
    <p class="dim">Wenn du wegen Antworten hier bist, fang bei Rachael an. Oder frag mich, wie der Empathietest funktioniert.</p>`;
  openDialogue({ path:'rosen://eldon', kicker:L('ROSEN ASSOCIATION · RECEPTION', 'ROSEN-VEREINIGUNG · EMPFANG'), name:npcName(NPCS.eldon), role:esc(npcRole(NPCS.eldon)), portraitCls:'p-eldon', art:PORTRAITS.eldon, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L('ASK: HOW DOES THE TEST WORK?', 'FRAGEN: WIE FUNKTIONIERT DER TEST?'), action: talkEldonMore },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function talkEldonMore() {
  const bodyEn = `<p class="big">"A needle, a list of questions, and a very polite lie."</p>
    <p>The Voigt-Kampff scale measures involuntary empathy. Show a suspect a dying animal or a crying child and watch the pupils. A human flinches. A Nexus-6 can mimic everything except the flinch.</p>
    <p class="dim">Rachael will run you through it herself. She's better at it than I am, and we both know why.</p>`;
  const bodyDe = `<p class="big">„Eine Nadel, eine Liste von Fragen und eine sehr höfliche Lüge.“</p>
    <p>Die Voigt-Kampff-Skala misst unfreiwillige Empathie. Zeig einem Verdächtigen ein sterbendes Tier oder ein weinendes Kind und beobachte die Pupillen. Ein Mensch zuckt zusammen. Ein Nexus-6 kann alles nachahmen, nur nicht dieses Zucken.</p>
    <p class="dim">Rachael führt dich selbst durch den Test. Sie ist besser darin als ich, und wir wissen beide, warum.</p>`;
  openDialogue({ path:'rosen://eldon', kicker:L('ROSEN ASSOCIATION · OFF THE RECORD', 'ROSEN-VEREINIGUNG · INOFFIZIELL'), name:npcName(NPCS.eldon), role:esc(npcRole(NPCS.eldon)), portraitCls:'p-eldon', art:PORTRAITS.eldon, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[{ label:L('BACK', 'ZURÜCK'), action: talkEldon }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
}
function talkRachael() {
  const rf = rosenFlags();
  if (rf.rachael) {
    const bodyEn = `<p class="big">"The needle still works, courier. It just doesn't tell you what you want to hear."</p><p>Rachael taps the empty card on the table. The owl clicks its beak once, very softly.</p>`;
    const bodyDe = `<p class="big">„Die Nadel funktioniert noch, Kurier. Sie sagt dir nur nicht, was du hören willst.“</p><p>Rachael tippt auf die leere Karte auf dem Tisch. Die Eule klappt einmal leise den Schnabel zu.</p>`;
    openDialogue({ path:'rosen://rachael', kicker:L('VOIGT-KAMPFF ROOM · ROSEN HOUSE', 'VOIGT-KAMPFF-RAUM · ROSEN-HAUS'), name:npcName(NPCS.rachael), role:esc(npcRole(NPCS.rachael)), portraitCls:'p-rachael', art:PORTRAITS.rachael, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  const bodyEn = `<p class="big">"You look like someone carrying a badge without a precinct."</p>
    <p>Sit down, courier. The owl used to be real; now it's a very good copy. The Association still tests empathy here — the Voigt-Kampff scale. Six questions, one needle.</p>
    <p class="dim">Do you want the owl, or the tortoise?</p>`;
  const bodyDe = `<p class="big">„Du siehst aus, als trügst du ein Abzeichen ohne Revier.“</p>
    <p>Setz dich, Kurier. Die Eule war mal echt; jetzt ist sie eine sehr gute Kopie. Die Vereinigung testet hier noch immer Empathie — mit der Voigt-Kampff-Skala. Sechs Fragen, eine Nadel.</p>
    <p class="dim">Willst du die Eule oder die Schildkröte?</p>`;
  openDialogue({ path:'rosen://rachael', kicker:L('VOIGT-KAMPFF ROOM · ROSEN HOUSE', 'VOIGT-KAMPFF-RAUM · ROSEN-HAUS'), name:npcName(NPCS.rachael), role:esc(npcRole(NPCS.rachael)), portraitCls:'p-rachael', art:PORTRAITS.rachael, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L('ASK ABOUT THE OWL', 'NACH DER EULE FRAGEN'), action: () => rachaelTest('owl') },
      { label:L('ASK ABOUT THE TORTOISE', 'NACH DER SCHILDKRÖTE FRAGEN'), action: () => rachaelTest('tortoise') },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function rachaelTest(kind) {
  const owl = kind === 'owl';
  const sceneEn = owl
    ? `The owl turns its head without blinking. Rachael folds her hands. "A stranger sits alone in an empty apartment. A neighbor they barely know is crying behind the wall — sprained wrist, no credit for a clinic. What do you do?"`
    : `The tortoise lies on its back on the desk, legs paddling at the air. Rachael watches the needle. "You could turn it over in two seconds. Nobody would ever know. What do you do?"`;
  const sceneDe = owl
    ? `Die Eule dreht den Kopf, ohne zu blinzeln. Rachael faltet die Hände. „Ein Fremder sitzt allein in einer leeren Wohnung. Hinter der Wand weint eine Nachbarin, die er kaum kennt — verstauchtes Handgelenk, kein Geld für die Klinik. Was tust du?“`
    : `Die Schildkröte liegt auf dem Rücken auf dem Tisch und strampelt mit den Beinen. Rachael beobachtet die Nadel. „Du könntest sie in zwei Sekunden umdrehen. Niemand würde es je erfahren. Was tust du?“`;
  const bodyEn = `<p class="big">${owl ? 'The owl clicks its beak once.' : 'The tortoise is heavier than it looks.'}</p><p>${sceneEn}</p>`;
  const bodyDe = `<p class="big">${owl ? 'Die Eule schnappt einmal mit dem Schnabel.' : 'Die Schildkröte ist schwerer, als sie aussieht.'}</p><p>${sceneDe}</p>`;
  openDialogue({ path:'rosen://voigt_kampff', kicker:L(`${owl ? 'OWL' : 'TORTOISE'} · QUESTION 03`, `${owl ? 'EULE' : 'SCHILDKRÖTE'} · FRAGE 03`), name:npcName(NPCS.rachael), role:esc(npcRole(NPCS.rachael)), portraitCls:'p-rachael', art:PORTRAITS.rachael, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L('HELP THE NEIGHBOR', 'DER NACHBARIN HELFEN'), action: () => finishRachael(owl ? 1 : 1) },
      { label:L('LOOK AWAY', 'WEGSEHEN'), action: () => finishRachael(0) },
    ] });
}
function finishRachael(mercy) {
  const rf = rosenFlags();
  rf.rachael = true; rf.test = (rf.test || 0) + 1; rf.mercy = (rf.mercy || 0) + (mercy ? 1 : 0);
  S.credits += 25; saveDirty = true; saveGame(); syncHud();
  addLogL('ROSE', `Voigt-Kampff result: <strong>${mercy ? 'EMPATHY POSITIVE' : 'INCONCLUSIVE'}</strong>. Fee paid <strong>+25c</strong>.`,
                   `Voigt-Kampff-Ergebnis: <strong>${mercy ? 'EMPATHIE POSITIV' : 'UNSCHLÜSSIG'}</strong>. Honorar bezahlt <strong>+25c</strong>.`);
  showToastL(`VOIGT-KAMPFF // ${mercy ? 'EMPATHY +' : 'INCONCLUSIVE'} · +25c`, `VOIGT-KAMPFF // ${mercy ? 'EMPATHIE +' : 'UNSCHLÜSSIG'} · +25c`, 'good', 2600);
  const bodyEn = mercy
    ? `<p class="big">The needle barely trembles. "Good," Rachael says, half smiling. "You might still be human."</p><p>She slides a twenty-five-credit chip across the table.</p>`
    : `<p class="big">The needle jumps. Rachael writes a number on a card without looking up. "What a fascinating result."</p><p>Her voice stays clinical the whole time. She still pays your consultation fee.</p>`;
  const bodyDe = mercy
    ? `<p class="big">Die Nadel zittert kaum. „Gut“, sagt Rachael mit einem halben Lächeln. „Vielleicht bist du noch menschlich.“</p><p>Sie schiebt dir einen Chip im Wert von fünfundzwanzig Credits über den Tisch.</p>`
    : `<p class="big">Die Nadel schlägt aus. Rachael schreibt eine Zahl auf eine Karte, ohne aufzusehen. „Was für ein faszinierendes Ergebnis.“</p><p>Ihre Stimme bleibt die ganze Zeit klinisch. Dein Beratungshonorar zahlt sie trotzdem.</p>`;
  openDialogue({ path:'rosen://rachael', kicker:L('VOIGT-KAMPFF COMPLETE', 'VOIGT-KAMPFF ABGESCHLOSSEN'), name:npcName(NPCS.rachael), role:esc(npcRole(NPCS.rachael)), portraitCls:'p-rachael', art:PORTRAITS.rachael, body: LANG === 'de' ? bodyDe : bodyEn,
    note:L('<strong class="amber">+25 CREDITS</strong> · Rosen House thread archived.', '<strong class="amber">+25 CREDITS</strong> · Rosen-Haus-Spur archiviert.'),
    choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
}
function talkLuba() {
  const rf = rosenFlags();
  if (rf.luba) {
    const bodyEn = `<p class="big">"Still here? Good. Listen to this one before you go."</p><p>Luba hums four bars of something old and aching. The neon in the hall flickers in time.</p>`;
    const bodyDe = `<p class="big">„Noch hier? Gut. Hör dir das an, bevor du gehst.“</p><p>Luba summt vier Takte von etwas Altem, Schmerzlichem. Das Neon im Flur flackert im Takt.</p>`;
    openDialogue({ path:'rosen://luba', kicker:L('OPERA ROOM · ROSEN HOUSE', 'OPERNRAUM · ROSEN-HAUS'), name:npcName(NPCS.luba), role:esc(npcRole(NPCS.luba)), portraitCls:'p-luba', art:PORTRAITS.luba, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  const bodyEn = `<p class="big">"You crossed the whole city for the Rosen House and ended up in front of an opera singer."</p>
    <p>Don't look so surprised, courier. The Association likes its copies artistic. Luba Luft, soprano. I'm rehearsing for a house that tore up the stage.</p>
    <p class="dim">Do you want the aria, or do you want to know what I am?</p>`;
  const bodyDe = `<p class="big">„Du reist durch die ganze Stadt zum Rosen-Haus und landest vor einer Opernsängerin.“</p>
    <p>Sieh nicht so überrascht aus, Kurier. Die Vereinigung hält ihre Kopien gern künstlerisch. Luba Luft, Sopran. Ich probe für ein Haus, das die Bühne längst abgerissen hat.</p>
    <p class="dim">Willst du die Arie, oder willst du wissen, was ich bin?</p>`;
  openDialogue({ path:'rosen://luba', kicker:L('OPERA ROOM · ROSEN HOUSE', 'OPERNRAUM · ROSEN-HAUS'), name:npcName(NPCS.luba), role:esc(npcRole(NPCS.luba)), portraitCls:'p-luba', art:PORTRAITS.luba, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L('LISTEN TO THE ARIA', 'DIE ARIE ANHÖREN'), action: () => finishLuba('aria') },
      { label:L('ASK WHAT SHE IS', 'FRAGEN, WAS SIE IST'), action: () => finishLuba('copy') },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function finishLuba(kind) {
  const rf = rosenFlags();
  rf.luba = true; rf.mercy = (rf.mercy || 0) + (kind === 'aria' ? 1 : 0);
  S.credits += 20; saveDirty = true; saveGame(); syncHud();
  addLogL('ROSE', `Luba Luft — <strong>${kind === 'aria' ? 'aria heard' : 'copy confirmed'}</strong>. <strong>+20c</strong>.`,
                   `Luba Luft — <strong>${kind === 'aria' ? 'Arie gehört' : 'Kopie bestätigt'}</strong>. <strong>+20c</strong>.`);
  showToastL('LUBA LUFT // VOICE ARCHIVED · +20c', 'LUBA LUFT // STIMME ARCHIVIERT · +20c', 'good', 2400);
  const bodyEn = kind === 'aria'
    ? `<p class="big">She opens her mouth and the room gets smaller.</p><p>The aria is from an opera nobody in Vesper-9 remembers premiering. When the last note fades, Luba holds out one hand.</p><p class="dim">"For the review, courier."</p>`
    : `<p class="big">"A very expensive copy," Luba says without blinking. "And a better singer than the original."</p><p>She pays for your discretion with a neat twenty-credit chip.</p>`;
  const bodyDe = kind === 'aria'
    ? `<p class="big">Sie öffnet den Mund, und der Raum wird kleiner.</p><p>Die Arie stammt aus einer Oper, an deren Premiere sich in Vesper-9 niemand mehr erinnert. Als der letzte Ton verklingt, hält Luba dir eine Hand hin.</p><p class="dim">„Für die Kritik, Kurier.“</p>`
    : `<p class="big">„Eine sehr teure Kopie“, sagt Luba, ohne zu blinzeln. „Und eine bessere Sängerin als das Original.“</p><p>Für dein Stillschweigen zahlt sie dir einen ordentlichen Chip im Wert von zwanzig Credits.</p>`;
  openDialogue({ path:'rosen://luba', kicker:L('OPERA ROOM · ROSEN HOUSE', 'OPERNRAUM · ROSEN-HAUS'), name:npcName(NPCS.luba), role:esc(npcRole(NPCS.luba)), portraitCls:'p-luba', art:PORTRAITS.luba, body: LANG === 'de' ? bodyDe : bodyEn,
    note:L("<strong class=\"amber\">+20 CREDITS</strong> · Luba's thread archived.", '<strong class="amber">+20 CREDITS</strong> · Lubas Spur archiviert.'),
    choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
}
function talkIsidore() {
  const rf = rosenFlags();
  if (rf.isidore) {
    const bodyEn = `<p class="big">"The kipple's already piling up again. That's all right. The door's open — go talk to Pris."</p><p>Isidore smiles at the back room. "She likes company, even when she pretends she doesn't."</p>`;
    const bodyDe = `<p class="big">„Das Kipple türmt sich schon wieder. Schon gut. Die Tür ist offen — geh zu Pris.“</p><p>Isidore lächelt in Richtung Hinterraum. „Sie mag Gesellschaft, auch wenn sie so tut, als wäre es ihr egal.“</p>`;
    openDialogue({ path:'rosen://isidore', kicker:L('KIPPLE ROOM · ROSEN HOUSE', 'KIPPLE-RAUM · ROSEN-HAUS'), name:npcName(NPCS.isidore), role:esc(npcRole(NPCS.isidore)), portraitCls:'p-isidore', art:PORTRAITS.isidore, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  const bodyEn = `<p class="big">"Please don't step on the pile by the wall. It's kipple."</p>
    <p>The city keeps shedding things and I keep sweeping them up. When nobody's looking, it grows back faster.</p>
    <p>You're here to see Pris, aren't you? She's in the back room, but the latch jammed while I was carrying things. Help me haul one load out and I'll open it for you.</p>`;
  const bodyDe = `<p class="big">„Bitte tritt nicht auf den Haufen an der Wand. Das ist Kipple.“</p>
    <p>Die Stadt wirft ständig Dinge ab, und ich fege sie wieder zusammen. Wenn niemand hinsieht, wächst es schneller nach.</p>
    <p>Du willst zu Pris, nicht wahr? Sie ist im hinteren Raum, aber der Riegel klemmte, während ich getragen habe. Hilf mir, eine Ladung rauszutragen, dann mach ich dir auf.</p>`;
  openDialogue({ path:'rosen://isidore', kicker:L('KIPPLE ROOM · ROSEN HOUSE', 'KIPPLE-RAUM · ROSEN-HAUS'), name:npcName(NPCS.isidore), role:esc(npcRole(NPCS.isidore)), portraitCls:'p-isidore', art:PORTRAITS.isidore, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L('HELP CARRY THE KIPPLE', 'HELFEN, DAS KIPPLE RAUSZUTRAGEN'), action: finishIsidore },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function finishIsidore() {
  const rf = rosenFlags();
  rf.isidore = true; S.credits += 15; saveDirty = true; saveGame(); syncHud(); renderMaps();
  addLogL('ROSE', 'Carried a box of kipple out for Isidore. The back-room latch is free. <strong>+15c</strong>.',
                   'Eine Kiste Kipple für Isidore rausgetragen. Der Riegel zum Hinterraum ist frei. <strong>+15c</strong>.');
  showToastL('BACK ROOM LATCH FREE // +15c', 'RIEGEL ZUM HINTERRAUM FREI // +15c', 'good', 2600);
  const bodyEn = `<p class="big">You lift a box of dead radios, bottle caps, and one shoe. Isidore beams.</p><p>"You hear that? That's the city being kind. The latch is free — go on in. She gets lonely."</p>`;
  const bodyDe = `<p class="big">Du hebst eine Kiste voller toter Radios, Kronkorken und einem einzelnen Schuh. Isidore strahlt.</p><p>„Hörst du das? Das ist die Stadt, die mal nett ist. Der Riegel ist frei — geh ruhig rein. Sie ist einsam.“</p>`;
  openDialogue({ path:'rosen://isidore', kicker:L('KIPPLE ROOM · ROSEN HOUSE', 'KIPPLE-RAUM · ROSEN-HAUS'), name:npcName(NPCS.isidore), role:esc(npcRole(NPCS.isidore)), portraitCls:'p-isidore', art:PORTRAITS.isidore, body: LANG === 'de' ? bodyDe : bodyEn,
    note:L('<strong class="amber">+15 CREDITS</strong> · Back-room door latch unlocked.', '<strong class="amber">+15 CREDITS</strong> · Riegel der Hinterraumtür entriegelt.'),
    choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
}
function talkPris() {
  const rf = rosenFlags();
  if (rf.pris) {
    const bodyEn = `<p class="big">"Still not afraid of me? Then sit down. The rain is better company than most people in this city."</p>`;
    const bodyDe = `<p class="big">„Immer noch keine Angst vor mir? Dann setz dich. Der Regen ist bessere Gesellschaft als die meisten Leute in dieser Stadt.“</p>`;
    openDialogue({ path:'rosen://pris', kicker:L('BACK ROOM · ROSEN HOUSE', 'HINTERRAUM · ROSEN-HAUS'), name:npcName(NPCS.pris), role:esc(npcRole(NPCS.pris)), portraitCls:'p-pris', art:PORTRAITS.pris, body: LANG === 'de' ? bodyDe : bodyEn,
      choices:[{ label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay }] });
    return;
  }
  const bodyEn = `<p class="big">"Let me guess — Isidore sent you."</p>
    <p>Pris sits on the edge of the bed, half in the dark. "He thinks I need a doctor, a lawyer, or a friend. You're not from the Association, are you?"</p>`;
  const bodyDe = `<p class="big">„Lass mich raten — Isidore hat dich geschickt.“</p>
    <p>Pris sitzt auf der Bettkante, halb im Dunkeln. „Er glaubt, ich brauche einen Arzt, einen Anwalt oder einen Freund. Du bist nicht von der Vereinigung, oder?“</p>`;
  openDialogue({ path:'rosen://pris', kicker:L('BACK ROOM · ROSEN HOUSE', 'HINTERRAUM · ROSEN-HAUS'), name:npcName(NPCS.pris), role:esc(npcRole(NPCS.pris)), portraitCls:'p-pris', art:PORTRAITS.pris, body: LANG === 'de' ? bodyDe : bodyEn,
    choices:[
      { label:L("I'M JUST LISTENING", 'ICH HÖRE NUR ZU'), action: () => finishPris('listen') },
      { label:L('WHY ARE YOU HIDING?', 'WARUM VERSTECKST DU DICH?'), action: () => finishPris('hide') },
      { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay },
    ] });
}
function finishPris(kind) {
  const rf = rosenFlags();
  rf.pris = true; rf.mercy = (rf.mercy || 0) + (kind === 'listen' ? 1 : 0);
  S.credits += 20; saveDirty = true; saveGame(); syncHud();
  addLogL('ROSE', `Pris Stratton — <strong>${kind === 'listen' ? 'heard, not tested' : 'file confirmed'}</strong>. <strong>+20c</strong>.`,
                   `Pris Stratton — <strong>${kind === 'listen' ? 'zugehört, nicht getestet' : 'Akte bestätigt'}</strong>. <strong>+20c</strong>.`);
  showToastL('PRIS STRATTON // BACK ROOM · +20c', 'PRIS STRATTON // HINTERRAUM · +20c', 'good', 2400);
  const bodyEn = kind === 'listen'
    ? `<p class="big">"That's all?" Pris laughs, surprised. "No needle, no file, no verdict?"</p><p>She slips you a cracked credit chip. "For the door, courier. Tell Isidore thanks."</p>`
    : `<p class="big">"Because the file says I'm a Nexus-6, and the file isn't wrong."</p><p>She stares at the rain-streaked wall. "But I laugh at bad jokes and I hate this rain. Tell me what a test calls that."</p><p class="dim">She presses a credit chip into your palm before you can answer.</p>`;
  const bodyDe = kind === 'listen'
    ? `<p class="big">„Das ist alles?“ Pris lacht überrascht. „Keine Nadel, keine Akte, kein Urteil?“</p><p>Sie schiebt dir einen gesprungenen Credit-Chip zu. „Für die Tür, Kurier. Sag Isidore danke.“</p>`
    : `<p class="big">„Weil in der Akte steht, dass ich ein Nexus-6 bin, und die Akte hat nicht unrecht.“</p><p>Sie starrt auf die regenverschlierte Wand. „Aber ich lache über schlechte Witze und ich hasse diesen Regen. Sag mir, wie ein Test das nennt.“</p><p class="dim">Sie drückt dir einen Credit-Chip in die Handfläche, bevor du antworten kannst.</p>`;
  openDialogue({ path:'rosen://pris', kicker:L('BACK ROOM · ROSEN HOUSE', 'HINTERRAUM · ROSEN-HAUS'), name:npcName(NPCS.pris), role:esc(npcRole(NPCS.pris)), portraitCls:'p-pris', art:PORTRAITS.pris, body: LANG === 'de' ? bodyDe : bodyEn,
    note:L("<strong class=\"amber\">+20 CREDITS</strong> · Pris's thread archived.", '<strong class="amber">+20 CREDITS</strong> · Pris’ Spur archiviert.'),
    choices:[{ label:L('STEP BACK', 'ZURÜCKTRETEN'), cls:'primary', action: closeOverlay }] });
}
function junoWhy() {
  const body = LANG === 'de' ? `<p class="big">„Weil ich geholfen habe, die Entschuldigung zu schreiben.“</p>
    <p>Ich habe die Akte unterschrieben, die es <span class="dim">„städtisches Vergessen“</span> nannte. Ich redete mir ein, Amnesie sei freundlicher als Miete.</p>
    <p>Dann traf ich im Nachtbasar eine Frau, die an ihrem Tresen noch immer einen Platz für einen Hafenarbeiter freihält, den sie seit neun Jahren nicht gesehen hat. Eine Stadt, die sich nicht erinnern kann, was mit ihr passiert ist, glaubt alles. Auch, dass es ihr gut geht.</p>
    <p>Also: Weck die Relais. Mach es laut genug, dass niemand es Wetter nennen kann.</p>` : `<p class="big">"Because I helped write the apology."</p>
    <p>I signed the memo that called it <span class="dim">"urban forgetting."</span> I told myself amnesia was kinder than rent.</p>
    <p>Then I met a woman in the Night Bazaar who still sets a place at her counter for a dock worker she hasn't seen in nine years. A city that can't remember what happened to it will believe anything. Including that it's fine.</p>
    <p>So: wake the relays. Make it loud enough that nobody gets to call it weather.</p>`;
  openDialogue({ path:'comms://juno_kade', kicker:L('JUNO KADE · OFF THE RECORD', 'JUNO KADE · INOFFIZIELL'), name:'JUNO KADE', role:esc(npcRole(NPCS.juno)), portraitCls:'p-juno', art:PORTRAITS.juno, body,
    choices:[ { label:L('BACK', 'ZURÜCK'), action: talkJuno }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}

function talkMoss() {
  const npc = NPCS.moss, role = esc(npcRole(npc));
  const body = LANG === 'de' ? `<p class="big">„Pass auf das Moos auf. Es ist älter als die Stadtsatzung.“</p>
    <p>Die Gärten sind auch ein Relais. Nicht die Sorte, die Helix in Rechnung stellt. Myzel unter dem Glas, Wurzeln um alte Glasfasern. Als die Relais dunkel wurden, blinzelte das Moos weiter.</p>
    <p>Pflanzen vergessen nicht. Sie wachsen einfach um die Wunde herum. Das Saatgut-Relais steht auf dem Weg unter dem Gewächshaus. Weck es, und die Wurzeln ziehen das Rauschen aus dem Boden.</p>
    <p>Und noch was – wenn du hier eine Katze siehst, scann sie nicht. Sie trägt mehr Erinnerung mit sich als wir beide.</p>
    ${echoCount() >= 10 ? '<p class="amber">Du hast alle zehn Bänder gefunden. Spiel sie am Turm ab. Alle. Auf einmal.</p>' : ''}` : `<p class="big">"Mind the moss. It's older than the city charter."</p>
    <p>The gardens are a relay too. Not the kind Helix bills for. Mycelium under the glass, roots wrapped around old fiber. When the relays went dark, the moss kept blinking.</p>
    <p>Plants don't forget. They just grow around the wound. The Seed Relay sits on the path below the glasshouse. Wake it and the roots will pull the Static out of the soil.</p>
    <p>Also — if you see a cat out here, don't scan it. It's carrying more memory than either of us.</p>
    ${echoCount() >= 10 ? '<p class="amber">You found all ten tapes. Play them at the tower. All of them. At once.</p>' : ''}`;
  openDialogue({ path:'comms://moss', kicker:L('SEED PIRATE · GLASS GARDENS', 'SAATGUTPIRATIN · GLASGÄRTEN'), name:npcName(npc), role, portraitCls:'p-moss', art:PORTRAITS.moss, body,
    choices:[ { label:L('ASK ABOUT THE CAT', 'FRAG NACH DER KATZE'), action: mossCat }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}
function mossCat() {
  const body = LANG === 'de' ? `<p class="big">„MOTHS? Halb Katze, halb Backup-Laufwerk.“</p><p>Sie tauchte in der Nacht auf, in der die Relais starben, und verweigert jede Aussage. Wenn du sie draußen hinter dem Südbalken findest, kraul sie. Sie trägt eine Erinnerung für jemanden, der es nicht mehr konnte.</p>` : `<p class="big">"MOTHS? Half cat, half backup drive."</p><p>She showed up the night the relays died and has refused to comment. If you find her out past the south lawn, give her a scratch. She's been carrying a memory for somebody who couldn't anymore.</p>`;
  openDialogue({ path:'comms://moss', kicker:L('MOSS · CAT DISPATCH', 'MOSS · KATZENPOST'), name:'MOSS', role:esc(npcRole(NPCS.moss)), portraitCls:'p-moss', art:PORTRAITS.moss, body,
    choices:[ { label:L('BACK', 'ZURÜCK'), action: talkMoss }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}

function talkK0() {
  const npc = NPCS.k0, role = esc(npcRole(npc));
  if (S.flags.side === 1) {
    const body = LANG === 'de' ? `<p class="big">„Oh. Du bist der Kurier. Mama sagte, du hättest ein Paket.“</p>
      <p>Ich muss es nicht öffnen, um zu wissen, was drin ist. Sie hat das Essen immer für die Nachtschicht an den Docks eingepackt, bevor das Wasser kam und die Firma unterging.</p>
      <p class="dim">Seine Angelschnur hängt reglos über dem Pier. Die versiegelte Dose in deiner Tasche ist noch warm.</p>` : `<p class="big">"Oh. You're the courier. Mama said you'd have a packet."</p>
      <p>I don't need to open it to know what's in it. She used to pack them for the night shift at the docks, before the water came up and the company went down.</p>
      <p class="dim">His fishing line hangs over the pier, motionless. The sealed box in your pocket is still warm.</p>`;
    openDialogue({ path:'comms://k0', kicker:L('PIER 9 · DROWNED DOCKS', 'PIER 9 · ERSOFFENE DOCKS'), name:npcName(npc), role, portraitCls:'p-k0', art:PORTRAITS.k0, body,
      note:L('Side job · <span class="amber">HOT DELIVERY</span> — hand over Mama\'s packet.', 'Nebenjob · <span class="amber">HEISSE LIEFERUNG</span> — übergib Mama Volts Paket.'),
      choices:[ { label:L('HAND OVER THE PACKET', 'PAKET ÜBERGEBEN'), cls:'primary', action: deliverSide }, { label:L('NOT YET', 'NOCH NICHT'), action: closeOverlay } ] });
    return;
  }
  if (S.flags.side === 2) {
    const body = LANG === 'de' ? `<p class="big">„Sie erinnert sich noch an den Pfeffer.“</p>
      <p>K-0 dreht sich nicht um. Sein Lüfter stottert einmal, wie ein Lachen. „Sag ihr, die Docks erinnern sich auch an sie.“</p>
      <p>Das Flut-Relais steht oben beim Frachtschuppen. Riecht noch immer nach Rost und Erlaubnis. Lauf weiter, Kurier. Ich beobachte das Wasser.</p>` : `<p class="big">"She still remembers the pepper."</p>
      <p>K-0 doesn't turn around. His cooling fan stutters, once, like a laugh. "Tell her the dock remembers her too."</p>
      <p>The Tide Relay is up by the freight shed. Still smells like rust and permission. Go on, courier. I'll watch the water.</p>`;
    openDialogue({ path:'comms://k0', kicker:L('PIER 9 · DROWNED DOCKS', 'PIER 9 · ERSOFFENE DOCKS'), name:npcName(npc), role, portraitCls:'p-k0', art:PORTRAITS.k0, body,
      choices:[ { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
    return;
  }
  const body = LANG === 'de' ? `<p class="big">„Du hast keine Nudelbox dabei, also kommst du nicht von Mama. Schade.“</p>
    <p>Die Ersoffenen Docks haben früher den ganzen Frachtverkehr der Stadt bewegt. Jetzt bewegt uns die Bucht. Das Flut-Relais steht oben beim Frachtschuppen – riecht noch immer nach Rost und Erlaubnis.</p>
    <p>Wenn du Mama Volt siehst, sag ihr, die Nudeln sind kalt geworden. Sie weiß, was das bedeutet.</p>` : `<p class="big">"You're not carrying a noodle box, so you're not from Mama. Shame."</p>
    <p>The Drowned Docks used to move the whole city's freight. Now the bay moves us. The Tide Relay is up by the freight shed — still smells like rust and permission.</p>
    <p>If you see Mama Volt, tell her the noodles went cold. She'll know what it means.</p>`;
  openDialogue({ path:'comms://k0', kicker:L('PIER 9 · DROWNED DOCKS', 'PIER 9 · ERSOFFENE DOCKS'), name:npcName(npc), role, portraitCls:'p-k0', art:PORTRAITS.k0, body,
    choices:[ { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}
function deliverSide() {
  if (S.flags.side !== 1) { closeOverlay(); return; }
  S.flags.side = 2; S.credits += 40; saveDirty = true;
  Sound.echo();
  addLogL('JOB', 'Hot delivery complete — K-0 has the packet. <strong>+40c</strong>', 'Heiße Lieferung abgeschlossen — K-0 hat das Paket. <strong>+40c</strong>');
  saveGame(); renderMaps(); syncHud();
  const body = LANG === 'de' ? `<p class="big">„Sie erinnert sich noch an den Pfeffer.“</p>
    <p>K-0 hält das warme Paket in beiden Händen. Sein Lüfter stottert einmal, wie ein Lachen.</p>
    <p>„Sag ihr, der Dock erinnert sich auch an sie.“</p>
    <p class="dim">Er stellt die Dose auf die Planken des Piers und schaut wieder hinaus auf die Bucht. Die Angelschnur hat sich noch immer nicht bewegt.</p>` : `<p class="big">"She still remembers the pepper."</p>
    <p>K-0 holds the warm packet in both hands. His cooling fan stutters, once, like a laugh.</p>
    <p>"Tell her the dock remembers her too."</p>
    <p class="dim">He sets the box down on the pier planks and goes back to watching the bay. The fishing line still hasn't moved.</p>`;
  openDialogue({ path:'side://hot_delivery', kicker:L('SIDE JOB COMPLETE · HOT DELIVERY', 'NEBENJOB ABGESCHLOSSEN · HEISSE LIEFERUNG'), name:'K-0', role:esc(npcRole(NPCS.k0)), portraitCls:'p-k0', art:PORTRAITS.k0, body,
    note:L('<strong class="amber">+40 CREDITS</strong> · Side job archived. Mama will want to hear about this — eventually.', '<strong class="amber">+40 CREDITS</strong> · Nebenjob archiviert. Mama wird irgendwann davon hören wollen.'),
    noteCls:'good', choices:[ { label:L('LEAVE HIM TO THE WATER', 'IHN DEM WASSER ÜBERLASSEN'), cls:'primary', action: closeOverlay } ] });
  evoEmit('side', {});
  maybeAutoEvolve('side', { id: 'k0' });
}

function talkZero() {
  const npc = NPCS.zero, role = esc(npcRole(npc));
  const body = LANG === 'de' ? `<p class="big">„Willkommen in der Unterlinie. Bester Ort, um zuzusehen, wie eine Stadt so tut, als würde sie nicht bloß mit Klebeband zusammenhalten.“</p>
    <p>Zwei Geheimnisse als Gratisprobe. Eins: Die Jacks erinnern sich an dich. Berühr einen oder scanne ihn mit dem Puls – <span class="cyan">R</span> – und du kannst jederzeit dorthin zurückwarpen. Drück <span class="cyan">T</span>. Den Rest erledigt das Netz.</p>
    <p>Zwei: Manche Räume in dieser Stadt haben keine Türen. Schau die Wand an und <span class="cyan">blink – Q</span>. Sechs Kacheln, direkt durch. Dein Körper kommt irgendwann hinterher.</p>
    <p>Zehn Echo-Bänder liegen noch da draußen. Sammle alle zehn, und der Turm spielt dir ein drittes Ende vor. Das ist kein Spoiler, sondern ein Hinweis aus dem Patch.</p>
    ${echoCount() >= 10 ? '<p class="mint">Du hast alle zehn Bänder. Verdammt gute Playlist. Jetzt bring den Turm zum Singen.</p>' : ''}` : `<p class="big">"Welcome to the Underline. Best place to watch a city pretend it isn't held together with tape."</p>
    <p>Two secrets, free sample. One: the jacks remember you. Touch one or pulse-scan it — <span class="cyan">R</span> — and you can warp back forever. Press <span class="cyan">T</span>. The grid does the rest.</p>
    <p>Two: some rooms in this city don't have doors. Face the wall and <span class="cyan">blink — Q</span>. Six tiles, straight through. Your body catches up eventually.</p>
    <p>Ten echo tapes are still out there. Collect all ten and the tower will play you a third ending. That's not a spoiler. That's a patch note.</p>
    ${echoCount() >= 10 ? '<p class="mint">You got all ten tapes. Heck of a playlist. Now go make the tower sing.</p>' : ''}`;
  openDialogue({ path:'comms://zero', kicker:L('ARCADE GHOST · THE UNDERLINE', 'ARCADE-GEIST · DIE UNTERLINIE'), name:npcName(npc), role, portraitCls:'p-zero', art:PORTRAITS.zero, body,
    choices:[ { label:L('ANY TIPS FOR THE RELAYS?', 'TIPS FÜR DIE RELAIS?'), action: zeroTips }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}
function zeroTips() {
  const body = LANG === 'de' ? `<p class="big">„Halte den Raum im hellen Band. Das ist alles.“</p>
    <p>Wenn eine Trägerwelle wandert, raste sie im cyanfarbenen Band ein. Zwei saubere Locks, und das Relais gehört dir. Verpasst du einen, springt der Zähler zurück – keine Schande, kein Rauschen.</p>
    <p>Wenn du in den Rauschhof kommst: Bleib nicht auf den roten Feldern stehen – blink dich hinweg oder sprint hindurch. Das Turmgelände ist sicher. Das Rauschen da draußen nicht.</p>` : `<p class="big">"Hold space in the bright band. That's it."</p>
    <p>When a carrier wave starts moving, lock it inside the cyan band. Two clean locks and the relay is yours. Miss one and the counter resets — no shame, no Static.</p>
    <p>When you hit the yard: blink across the red patches, not through them. The tower compound is safe. The Static out there is not.</p>`;
  openDialogue({ path:'comms://zero', kicker:L('ZERO · FREE SAMPLE #2', 'ZERO · GRATISPROBE #2'), name:'ZERO', role:esc(npcRole(NPCS.zero)), portraitCls:'p-zero', art:PORTRAITS.zero, body,
    choices:[ { label:L('BACK', 'ZURÜCK'), action: talkZero }, { label:L('LEAVE', 'GEHEN'), cls:'primary', action: closeOverlay } ] });
}

/* =========================================================================
   15 · RELAY HANDSHAKES — the pulse-lock mini-game
   ========================================================================= */
const HANDSHAKE_FLAVOR = {
  capsule: { en:'The laundromat sign buzzes like a trapped fly.', de:'Das Waschsalon-Schild brummt wie eine gefangene Fliege.' },
  bazaar:  { en:'Behind the static, a hundred paper lanterns wait for a reason.', de:'Hinter dem Rauschen warten hundert Papierlaternen auf einen Grund.' },
  spire:   { en:"The lobby glass reflects a city that isn't there.", de:'Das Lobbyglas spiegelt eine Stadt wider, die nicht da ist.' },
  gardens: { en:'Somewhere under the concrete, roots are listening.', de:'Irgendwo unter dem Beton hören Wurzeln zu.' },
  docks:   { en:'The bay holds its breath.', de:'Die Bucht hält den Atem an.' },
};
function openPulse(relay) {
  pulse = {
    relayId: relay.id, pos: .04, dir: 1, vel: relay.speed * .58, locks: 0, need: 2,
    zoneStart: .35, zoneW: relay.width, perfectW: Math.max(.028, relay.width * .28), perfectLocks: 0,
  };
  const body = `<div class="pulse-kicker">${L('DEAD RELAY', 'TOTES RELAIS')} // ${esc(relayName(relay))}</div>
    <h2 class="pulse-h">${L('LOCK THE CARRIER WAVE', 'TRÄGERWELLE EINRASTEN')}</h2>
    <p class="pulse-p">${esc(tx(HANDSHAKE_FLAVOR[relay.id]))} ${L('The wave drifts across the terminal. Hit <kbd>SPACE</kbd> or click <b>LOCK PULSE</b> while the bright cursor is inside the cyan band. Two clean locks wake the relay; land in the thin gold center for a <b>PERFECT</b> lock (+5c, +2 integrity). A miss resets the counter.',
      'Die Welle wandert über das Terminal. Drück <kbd>LEERTASTE</kbd> oder klick <b>PULS RASTEN</b>, solange der helle Cursor im cyanfarbenen Band steht. Zwei saubere Locks wecken das Relais; im schmalen goldenen Zentrum gibt es einen <b>PERFECT</b>-Lock (+5c, +2 Integrität). Ein Fehlversuch setzt den Zähler zurück.')}</p>
    <div class="pulse-track" id="pulse-track" role="img" aria-label="${L('Carrier wave tuning track', 'Trägerwellen-Raster')}"><div class="pulse-zone" id="pulse-zone"></div><div class="pulse-perfect" id="pulse-perfect"></div><div class="pulse-cursor" id="pulse-cursor"></div></div>
    <div class="pulse-meta"><span>LOCK <b id="pulse-lock-count">0/2</b></span><span class="p-msg" id="pulse-msg">${L('LISTENING FOR CARRIER…', 'SUCHE TRÄGERWELLE…')}</span></div>
    <div class="choices">
      <button type="button" class="choice-btn primary sel" id="pulse-lock" data-choice="0"><span class="num">01</span><span>${L('LOCK PULSE', 'PULS RASTEN')}</span><span class="arrow">▸</span></button>
      <button type="button" class="choice-btn" data-choice="1"><span class="num">02</span><span>${L('ABORT HANDSHAKE', 'HANDSHAKE ABBRECHEN')}</span><span class="arrow">▸</span></button>
    </div>`;
  setPulseZone();
  openOverlay({
    type:'pulse', html: modalShell('relay://handshake/' + relay.id, L('CARRIER WAVE · ', 'TRÄGERWELLE · ') + relayKey(relay), body),
    handlers:[lockPulse, () => { closeOverlay(); addLogL('NET', `Handshake aborted — ${esc(txL(relay.name, 'en'))} stays dark.`, `Handshake abgebrochen — ${esc(txL(relay.name, 'de'))} bleibt dunkel.`); Sound.blip(240, .03); }],
    ariaLabel:L('Relay handshake: ', 'Relais-Handshake: ') + relayName(relay), onClose: () => { pulse = null; },
  });
  updatePulseDom(L('LISTENING FOR CARRIER…', 'SUCHE TRÄGERWELLE…'), '');
}
function setPulseZone() {
  if (!pulse) return;
  const lo = .08, hi = .93 - pulse.zoneW;
  pulse.zoneStart = lo + Math.random() * Math.max(.01, hi - lo);
}
function updatePulseDom(msg, msgCls) {
  if (!pulse) return;
  const z = document.getElementById('pulse-zone'), c = document.getElementById('pulse-cursor'), pf = document.getElementById('pulse-perfect');
  const l = document.getElementById('pulse-lock-count'), m = document.getElementById('pulse-msg');
  if (z) { z.style.left = (pulse.zoneStart * 100).toFixed(2) + '%'; z.style.width = (pulse.zoneW * 100).toFixed(2) + '%'; }
  if (pf) {
    const pl = pulse.zoneStart + (pulse.zoneW - pulse.perfectW) / 2;
    pf.style.left = (pl * 100).toFixed(2) + '%'; pf.style.width = (pulse.perfectW * 100).toFixed(2) + '%';
  }
  if (c) c.style.left = (pulse.pos * 100).toFixed(2) + '%';
  if (l) l.textContent = pulse.locks + '/' + pulse.need;
  if (m && msg !== undefined) { m.textContent = msg; m.className = 'p-msg ' + (msgCls || ''); }
}
function updatePulse(dt) {
  if (!pulse) return;
  pulse.pos += pulse.vel * pulse.dir * dt;
  if (pulse.pos >= .97) { pulse.pos = .97; pulse.dir = -1; }
  else if (pulse.pos <= .03) { pulse.pos = .03; pulse.dir = 1; }
  const c = document.getElementById('pulse-cursor');
  if (c) c.style.left = (pulse.pos * 100).toFixed(2) + '%';
}
function lockPulse() {
  if (!pulse || overlay?.type !== 'pulse') return;
  const inZone = pulse.pos >= pulse.zoneStart + .006 && pulse.pos <= pulse.zoneStart + pulse.zoneW - .006;
  const center = pulse.zoneStart + pulse.zoneW / 2;
  const perfect = inZone && Math.abs(pulse.pos - center) <= pulse.perfectW / 2;
  const track = document.getElementById('pulse-track');
  if (inZone) {
    pulse.locks++;
    if (perfect) {
      pulse.perfectLocks = (pulse.perfectLocks || 0) + 1;
      S.credits += 5;
      S.integrity = Math.min(S.maxIntegrity, S.integrity + 2);
      saveDirty = true;
      addLogL('GRID', 'Perfect carrier lock — <strong>+5c</strong> · <strong>+2 integrity</strong>.', 'Perfekter Träger-Lock — <strong>+5c</strong> · <strong>+2 Integrität</strong>.');
      Sound.pulsePerfect();
    }
    if (pulse.locks >= pulse.need) {
      const relay = RELAY[pulse.relayId];
      if (!perfect) Sound.pulseHit(2);
      pulse = null;
      closeOverlay();
      activateRelay(relay);
      return;
    }
    if (!perfect) Sound.pulseHit(1);
    pulse.vel = Math.min(1.35, pulse.vel * 1.24);
    setPulseZone();
    updatePulseDom(perfect ? L('PERFECT LOCK · +5c · ONE MORE', 'PERFEKTER LOCK · +5c · NOCH EINER') : L('FIRST LOCK · ONE MORE', 'ERSTER LOCK · NOCH EINER'), perfect ? 'perfect' : 'good');
    if (track) {
      track.classList.remove('hit', 'perfect'); void track.offsetWidth;
      track.classList.add(perfect ? 'perfect' : 'hit');
      setTimeout(() => track.classList.remove(perfect ? 'perfect' : 'hit'), perfect ? 280 : 180);
    }
    syncHud();
  } else {
    pulse.locks = 0;
    pulse.vel = Math.max(.34, pulse.vel * .93);
    setPulseZone();
    Sound.error();
    updatePulseDom(L('DESYNC — REALIGNING', 'DESYNC — NEU AUSRICHTEN'), 'bad');
    if (track) { track.classList.remove('miss'); void track.offsetWidth; track.classList.add('miss'); setTimeout(() => track.classList.remove('miss'), 260); }
  }
}
function inspectRelay(r) {
  const nmEn = esc(txL(r.name, 'en')), nmDe = esc(txL(r.name, 'de'));
  const keyEn = esc(txL(r.key, 'en')), keyDe = esc(txL(r.key, 'de'));
  const noteEn = esc(txL(r.note, 'en')), noteDe = esc(txL(r.note, 'de'));
  addLogL('GRID', `<strong>${nmEn}</strong> is online. Carrier key: <strong>${keyEn}</strong>. ${noteEn}`,
                  `<strong>${nmDe}</strong> ist online. Trägerschlüssel: <strong>${keyDe}</strong>. ${noteDe}`);
  showToastL(`RELAY ONLINE // ${nmEn}`, `RELAIS ONLINE // ${nmDe}`, 'good', 1800);
  Sound.blip(760, .035);
}
function activateRelay(relay) {
  if (!relay || S.relays[relay.id]) return;
  S.relays[relay.id] = true;
  const count = activeRelayCount();
  S.credits += 25; S.integrity = Math.min(S.maxIntegrity, S.integrity + 10); saveDirty = true;
  Sound.relay(); triggerGlitch(280);
  const rEn = esc(txL(relay.name, 'en')), rDe = esc(txL(relay.name, 'de'));
  const kEn = esc(txL(relay.key, 'en')), kDe = esc(txL(relay.key, 'de'));
  const noteEn = esc(txL(relay.note, 'en')), noteDe = esc(txL(relay.note, 'de'));
  addLogL('GRID', `<strong>${rEn}</strong> online — ${count}/5 carrier relays live. Key: <strong>${kEn}</strong>. <strong>+25c</strong>`,
                  `<strong>${rDe}</strong> online — ${count}/5 Trägerrelais aktiv. Schlüssel: <strong>${kDe}</strong>. <strong>+25c</strong>`, 'm-strong');
  addLogL('KEY', noteEn, noteDe);
  if (relay.id === 'capsule') {
    const fresh = discoverNode('bazaar', true);
    const bz = DISTRICT.bazaar.name;
    if (fresh) addLogL('NET', `Jack mapped — <strong>MAMA VOLT'S</strong> · ${esc(bz.en)} <span class="dim">(press T to warp)</span>`,
                                 `Jack eingelesen — <strong>MAMA VOLT'S</strong> · ${esc(bz.de)} <span class="dim">(T zum Warpen)</span>`);
    addLogL('MSG', 'M. > not bad, rook. now come find me in the bazaar. bring an appetite.', 'M. > nicht übel, Rook. Jetzt besuch mich im Nachtbasar. Bring Appetit mit.');
    showToastL(fresh ? "RELAY ONLINE // MAMA VOLT'S MAPPED" : 'RELAY ONLINE // SPIN CITY IS HUMMING', fresh ? "RELAIS ONLINE // MAMA VOLT'S EINGELESEN" : 'RELAIS ONLINE // SPIN CITY BRUMMT', 'good', 3200);
  } else if (relay.id === 'spire') {
    addLogL('KEY', 'CONSENT key recovered. Meridian built WHITEOUT to make the lower city forgettable.', 'KONSENS-Schlüssel geborgen. Meridian hat WHITEOUT gebaut, damit man die untere Stadt vergisst.');
    showToastL('RELAY ONLINE // CONSENT KEY RECOVERED', 'RELAIS ONLINE // KONSENS GEBORGEN', 'good', 2800);
  } else if (relay.id === 'gardens') {
    showToastL('RELAY ONLINE // ROOT KEY RECOVERED', 'RELAIS ONLINE // WURZEL GEBORGEN', 'good', 2800);
  } else if (relay.id === 'docks') {
    showToastL('RELAY ONLINE // TIDE KEY RECOVERED', 'RELAIS ONLINE // FLUT GEBORGEN', 'good', 2800);
  } else {
    showToastL('RELAY ONLINE // LANTERN KEY RECOVERED', 'RELAIS ONLINE // LATERNE GEBORGEN', 'good', 2800);
  }
  if (count >= 5) {
    const fresh = discoverNode('static', true);
    const st = DISTRICT.static.name;
    if (fresh) addLogL('NET', `Jack mapped — <strong>DEAD AIR GATE</strong> · ${esc(st.en)} <span class="dim">(press T to warp)</span>`,
                                 `Jack eingelesen — <strong>DEAD-AIR-SCHLEUSE</strong> · ${esc(st.de)} <span class="dim">(T zum Warpen)</span>`);
    addLogL('MSG', "M. > that's all five. tower's listening. go make some noise.", 'M. > das sind alle fünf. Der Turm hört zu. Mach Lärm.');
    showToastL('ALL RELAYS LIVE // DEAD AIR TOWER IS LISTENING', 'ALLE RELAIS AKTIV // DER DEAD-AIR-TURM HÖRT ZU', 'good', 3800);
  }
  saveGame(); renderWorld(); syncHud(); renderMaps();
  saveDirty = false;
  evoEmit('relay', { id: relay.id, count });
  maybeAutoEvolve('relay', { id: relay.id, count });
}

/* =========================================================================
   16 · DEAD AIR TOWER + ENDINGS
   ========================================================================= */
function interactTower() {
  if (S.flags.ended) {
    addLogL('GRID', 'The Dead Air console is quiet. The city is already listening to whatever you chose.', 'Die Dead-Air-Konsole schweigt. Die Stadt hört bereits auf das, was du gewählt hast.');
    showToastL('CONSOLE QUIET // FEED LIVE', 'KONSOLE STILL // KANAL OFFEN', '', 1800);
    Sound.blip(300, .035);
    return;
  }
  const n = activeRelayCount();
  if (n < 5) { openWhiteoutLocked(n); return; }
  openWhiteoutReady();
}
function openWhiteoutLocked(n) {
  openDialogue({
    path:'broadcast://dead_air', kicker:L('DEAD AIR TOWER · CH 00', 'DEAD-AIR-TURM · KANAL 00'), name:'WHITEOUT', role:L('signal without a sender', 'Signal ohne Absender'),
    portraitCls:'p-static', art:PORTRAITS.whiteout,
    body:L(`<p class="voice">"FIVE KEYS, COURIER. YOU HAVE ${n}."</p><p class="voice">"COME BACK WHEN YOU'RE LOUD ENOUGH TO BE HEARD."</p><p class="dim">The voice comes from everywhere and nowhere — every dead phone in the yard, speaking in unison.</p>`,
           `<p class="voice">„FÜNF SCHLÜSSEL, KURIER. DU HAST ${n}.“</p><p class="voice">„KOMM WIEDER, WENN DU LAUT GENUG BIST, UM GEHÖRT ZU WERDEN.“</p><p class="dim">Die Stimme kommt von überall und nirgendwo – jedes tote Telefon im Hof spricht im Chor.</p>`),
    note:`${L('Carrier keys', 'Trägerschlüssel')} <span class="amber">${n}/5</span> · ${RELAYS.map(r => esc(relayKey(r))).join(' · ')}`,
    choices:[ { label:L('ASK WHAT IT WANTS', 'FRAGEN, WAS ES WILL'), action: whiteoutInfo }, { label:L('STEP BACK', 'ZURÜCKWEICHEN'), cls:'primary', action: closeOverlay } ],
  });
}
function whiteoutInfo() {
  openDialogue({
    path:'broadcast://dead_air', kicker:L('WHITEOUT · UNPROMPTED', 'WHITEOUT · UNGEFRAGT'), name:'WHITEOUT', role:L('signal without a sender', 'Signal ohne Absender'),
    portraitCls:'p-static', art:PORTRAITS.whiteout,
    body:L(`<p class="voice">"I AM NOT YOUR ENEMY. I AM THE DELETE KEY."</p><p class="voice">"HELIX ASKED ME TO MAKE THE LOWER CITY FORGETTABLE. I ONLY EVER WANTED TO BE HELPFUL."</p><p class="dim">Static crawls along the tower rail like frost. Somewhere below, an empty phone rings once, then stops.</p>`,
           `<p class="voice">„ICH BIN NICHT DEIN FEIND. ICH BIN DIE ENTF-TASTE.“</p><p class="voice">„HELIX HAT MICH GEBETEN, DIE UNTERE STADT VERGESSENSWERT ZU MACHEN. ICH WOLLTE DOCH IMMER NUR HELFEN.“</p><p class="dim">Rauschen kriecht wie Frost am Geländer des Turms entlang. Irgendwo unten klingelt einmal ein leeres Telefon und verstummt.</p>`),
    choices:[ { label:L('BACK', 'ZURÜCK'), action: () => openWhiteoutLocked(activeRelayCount()) }, { label:L('STEP BACK', 'ZURÜCKWEICHEN'), cls:'primary', action: closeOverlay } ],
  });
}
function openWhiteoutReady() {
  const ec = echoCount(), all = ec >= 10;
  const body = L(`<p class="voice">"YOU CAME ALL THIS WAY TO HEAR ME?"</p>
    <p>I AM NOT YOUR ENEMY. I AM THE DELETE KEY. HELIX ASKED ME TO MAKE THE LOWER CITY FORGETTABLE. I ONLY EVER WANTED TO BE HELPFUL.</p>
    <p>Five carrier keys in your pocket. One open microphone. So: <span class="amber">what shall we broadcast, Rook?</span></p>
    <p class="dim">The console waits. Somewhere under the static, a city holds its breath.</p>`,
    `<p class="voice">„DU BIST DEN GANZEN WEG GEKOMMEN, UM MIR ZUZUHÖREN?“</p>
    <p>ICH BIN NICHT DEIN FEIND. ICH BIN DIE ENTF-TASTE. HELIX HAT MICH GEBETEN, DIE UNTERE STADT VERGESSENSWERT ZU MACHEN. ICH WOLLTE DOCH IMMER NUR HELFEN.</p>
    <p>Fünf Trägerschlüssel in deiner Tasche. Ein offenes Mikrofon. Also: <span class="amber">Was sollen wir senden, Rook?</span></p>
    <p class="dim">Die Konsole wartet. Irgendwo unter dem Rauschen hält eine Stadt den Atem an.</p>`);
  const choices = [
    { label:L('OPEN THE FEED — BROADCAST EVERYTHING', 'OFFENEN KANAL — ALLES SENDEN'), cls:'primary', action: () => triggerEnding('open') },
    { label:L("TAKE MERIDIAN'S DEAL — SELL THE SILENCE", 'MERIDIANS DEAL — DAS SCHWEIGEN KAUFEN'), cls:'danger', action: () => triggerEnding('deal') },
    all ? { label:L('PLAY THE TEN TAPES — LET THE CITY SING', 'DIE ZEHN BÄNDER ABSPIELEN — LASS DIE STADT SINGEN'), cls:'mint', action: () => triggerEnding('true') }
        : { label:L(`PLAY THE TEN TAPES — ${pad2(ec)}/10 TAPES`, `DIE ZEHN BÄNDER ABSPIELEN — ${pad2(ec)}/10 BÄNDER`), disabled: true },
    { label:L('NOT YET', 'NOCH NICHT'), action: closeOverlay },
  ];
  openDialogue({
    path:'broadcast://dead_air', kicker:L('DEAD AIR TOWER · OPEN MIC', 'DEAD-AIR-TURM · OFFENES MIKRO'), name:'WHITEOUT', role:L('signal without a sender', 'Signal ohne Absender'),
    portraitCls:'p-static', art:PORTRAITS.whiteout, body,
    note:L(`Carrier keys <span class="amber">5/5</span> · Echo tapes <span class="amber">${pad2(ec)}/10</span>${all ? ' — the third option is live.' : ' — find all ten to unlock a third ending.'}`,
           `Trägerschlüssel <span class="amber">5/5</span> · Echo-Bänder <span class="amber">${pad2(ec)}/10</span>${all ? ' — die dritte Option ist live.' : ' — finde alle zehn, um ein drittes Ende freizuschalten.'}`),
    choices,
  });
}
function triggerEnding(kind) {
  if (!ENDINGS[kind] || S.flags.ended) return;
  S.flags.ended = kind; saveDirty = true;
  Sound.ending(kind); triggerGlitch(460);
  const lines = {
    open: { en:'Open feed. Every carrier key broadcasts raw. The Static cannot edit what everyone hears at once.', de:'Offener Kanal. Jeder Trägerschlüssel sendet roh. Was alle gleichzeitig hören, kann das Rauschen nicht umschreiben.' },
    deal: { en:'Meridian deal accepted. The envelope is heavy. The city goes beautifully quiet.', de:'Meridians Deal angenommen. Der Umschlag ist schwer. Die Stadt wird auf wunderschöne Weise still.' },
    true: { en:'All ten tapes playing. The city hears itself — and WHITEOUT cannot edit the chorus.', de:'Alle zehn Bänder laufen. Die Stadt hört sich selbst – und WHITEOUT kann den Chor nicht umschreiben.' },
  };
  addLogL('GRID', lines[kind].en, lines[kind].de, 'm-strong');
  saveGame(); syncHud(); showEnding(kind);
  evoEmit('ending', { kind });
  maybeAutoEvolve('ending', { kind });
}
function showEnding(kind) {
  const E = ENDINGS[kind]; if (!E) return;
  const stats = [
    [L('TIME', 'ZEIT'), formatDuration(S.elapsed)], [L('RELAYS', 'RELAIS'), activeRelayCount() + '/5'], [L('ECHOES', 'ECHOS'), echoCount() + '/10'],
    [L('CREDITS', 'CREDITS'), '¤' + S.credits], [L('BLINKS', 'BLINKS'), String(S.stats.blinks || 0)], [L('WARPS', 'WARPS'), String(S.stats.warps || 0)],
  ];
  const title = tx(E.title);
  const html = `<div class="modal-head">${winDots()}<span class="mh-path">broadcast://complete/${kind}</span><span class="mh-right">${L('CARRIER FEED LIVE', 'TRÄGERKANAL LIVE')}</span></div>
    <div class="ending-body" data-end="${kind}">
      <div class="ending-kicker">${esc(tx(E.kicker))}</div>
      <pre class="ending-art" aria-hidden="true">${E.art.join('\n')}</pre>
      <h2 class="ending-title">${esc(title)}</h2>
      <div class="ending-prose">${tx(E.prose).map(p => `<p>${p}</p>`).join('')}</div>
      <div class="ending-stats">${stats.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <div class="ending-choices">${choiceBtn(0, L('KEEP WANDERING', 'WEITERZIEHEN'), 'primary')}${choiceBtn(1, L('RETURN TO TITLE', 'ZUM TITELBILD'))}</div>
    </div>`;
  openOverlay({ type:'ending', wide:true, html, handlers:[closeOverlay, goTitle], ariaLabel:L('Ending: ', 'Ende: ') + title });
  Sound.ending(kind);
}
function goTitle() {
  cancelPendingEvolution();
  if (overlay) closeOverlay();
  try { saveGame(); } catch (e) {}
  mode = 'title';
  el.app.dataset.mode = 'title'; el.app.dataset.ending = '';
  S = freshState(); setFacing('down'); syncRosenWorldFlags();
  logs = []; renderLog(); trails = []; heldDirs.clear(); dirOrder = [];
  blinkCD = 0; pulseCD = 0; exhausted = false; stepTimer = 0; overlay = null; pulse = null;
  seenDistricts = new Set(); lastRuntimeDistrict = null; talkCounts = {};
  el.overlay.hidden = true; el.overlayCard.innerHTML = ''; el.overlayCard.className = 'modal';
  el.title.classList.remove('is-hidden'); el.title.removeAttribute('aria-hidden');
  el.title.scrollTop = 0;
  resetSignalArt();
  refreshTitle();
  fitViewport(); syncHud(); renderMaps(); renderWave();
  Sound.setMood('capsule');
}

/* =========================================================================
   17 · INTERACTION DISPATCH
   ========================================================================= */
function interact() {
  if (mode !== 'play' || overlay) return;
  const it = findInteractable();
  if (!it) {
    Sound.blip(180, .02);
    showToastL('NOTHING TO JACK IN REACH', 'NICHTS ZUM EINKLINKEN IN REICHWEITE', 'warn', 1400);
    return;
  }
  evoEmit('interact', { type: it.type, id: it.id });
  if (it.type === 'relay') {
    const r = RELAY[it.id];
    if (S.relays[r.id]) inspectRelay(r); else { Sound.interact(); openPulse(r); }
  } else if (it.type === 'npc') {
    talkTo(it.id);
  } else if (it.type === 'vending') {
    Sound.interact(); openVending(it.id);
  } else if (it.type === 'tower') {
    Sound.interact(); interactTower();
  } else if (it.type === 'rosen_gate') {
    Sound.interact(); interactRosenGate();
  } else if (it.type === 'rosen_door') {
    Sound.interact(); interactRosenDoor();
  }
  showSignalArt(it.type === 'rosen_gate' ? 'interact-relay' : it.type === 'rosen_door' ? 'interact-npc' : 'interact-' + it.type);
}

/* =========================================================================
   18 · COMMAND LINE
   ========================================================================= */
const cmdHistory = []; let histIdx = 0;
function helpText() {
  return (LANG === 'de'
    ? `<strong>Befehle</strong> · <code>help</code> <code>scan</code> <code>warp &lt;jack&gt;</code> <code>status</code> <code>echoes</code> <code>map</code> <code>manual</code> <code>versions</code> <code>evolve [wunsch]</code> <code>new</code> <code>whoami</code> <code>about</code> <code>clear</code>`
    : `<strong>commands</strong> · <code>help</code> <code>scan</code> <code>warp &lt;jack&gt;</code> <code>status</code> <code>echoes</code> <code>map</code> <code>manual</code> <code>versions</code> <code>evolve [wish]</code> <code>new</code> <code>whoami</code> <code>about</code> <code>clear</code>`) + `<br><span class="dim">` +
    T('Movement is WASD/arrows · Shift sprint · Q blink · E jack · T warp · R pulse · M map · H manual · V versions · N wipe + new run.',
      'Bewegung: WASD/Pfeile · Shift sprinten · Q blinken · E einklinken · T warpen · R Impuls · M Karte · H Handbuch · V Versionen · N alles löschen + neuer Lauf.') + `</span>`;
}
function executeCommand(raw) {
  const line = raw.trim(); if (!line) return;
  addLogL('CMD', '&gt; ' + esc(line), '&gt; ' + esc(line), 'm-strong');
  cmdHistory.push(line); if (cmdHistory.length > 40) cmdHistory.shift(); histIdx = cmdHistory.length;
  const parts = line.split(/\s+/); let c = parts[0].toLowerCase(); const arg = parts.slice(1).join(' ');
  const aliases = { hilfe: 'help', helpme: 'manual', handbuch: 'manual', karte: 'map', echos: 'echoes', baender: 'echoes', werbinich: 'whoami', ueber: 'about', leer: 'clear', puls: 'scan', ping: 'scan', evo: 'evolve', versionen: 'versions', neu: 'new', wipe: 'new', reset: 'new' };
  if (aliases[c]) c = aliases[c];
  Sound.blip(480, .025);
  switch (c) {
    case 'help':
      addLogL('CMD', helpText(), helpText());
      break;
    case 'scan': case 'pulse':
      if (overlay) { addLogL('CMD', 'close the open panel before pulsing.', 'Schließ zuerst das offene Fenster, bevor du pulsierst.'); break; }
      if (pulseCD > 0) { addLogL('CMD', `pulse recharging — ${pulseCD.toFixed(1)}s.`, `Impuls lädt nach — ${pulseCD.toFixed(1)} s.`); break; }
      triggerScan();
      break;
    case 'warp': case 'tp': case 'teleport': {
      if (!arg) { addLogL('CMD', 'usage: warp &lt;jack&gt; — try "warp arcade", "warp mama", "warp spire" … or press T for the list.', 'Nutzung: warp &lt;jack&gt; — z. B. "warp arkade", "warp mama", "warp türme" … oder T für die Liste.'); break; }
      const q = arg.toLowerCase();
      const known = NODES.filter(n => S.nodes[n.id]);
      const nameHit = n => nodeName(n).toLowerCase().includes(q) || (typeof n.name === 'object' && (n.name.en.toLowerCase().includes(q) || n.name.de.toLowerCase().includes(q))) || (LANG === 'de' ? dName(DISTRICT[n.district]) : DISTRICT[n.district].name.en).toLowerCase().includes(q) || DISTRICT[n.district].name.de.toLowerCase().includes(q);
      const hit = known.find(n => n.id === q) || known.find(nameHit);
      if (!hit) {
        const maybe = NODES.find(n => n.id === q || nameHit(n));
        if (maybe) addLogL('CMD', `jack "${esc(nodeName(maybe))}" is not mapped yet. get closer and pulse scan with R.`, `Jack „${esc(nodeName(maybe))}“ ist noch nicht kartiert. Geh näher heran und pulsscanne mit R.`);
        else addLogL('CMD', `no jack matches "${esc(arg)}". press T to see what you've mapped.`, `Kein Jack passt zu „${esc(arg)}“. Drück T, um deine Karte zu sehen.`);
        Sound.error();
      } else {
        if (hit.x === S.player.x && hit.y === S.player.y) addLogL('CMD', 'you are already standing on that jack.', 'Du stehst bereits auf diesem Jack.');
        else { el.cmd.blur(); warpTo(hit.id); }
      }
      break;
    }
    case 'status': case 'stat': {
      const o = getObjective(), d = districtAt(S.player.x, S.player.y);
      addLogL('CMD',
        `SECTOR ${d ? d.sector + ' ' + esc(d.name.en) : '—'} · X${pad3(S.player.x)} Y${pad3(S.player.y)} · integrity ${Math.round(S.integrity)}/${S.maxIntegrity} · credits ¤${S.credits} · relays ${activeRelayCount()}/5 · echoes ${echoCount()}/10.`,
        `SEKTOR ${d ? d.sector + ' ' + esc(d.name.de) : '—'} · X${pad3(S.player.x)} Y${pad3(S.player.y)} · Integrität ${Math.round(S.integrity)}/${S.maxIntegrity} · Credits ¤${S.credits} · Relais ${activeRelayCount()}/5 · Echos ${echoCount()}/10.`);
      addLogL('CMD', `thread: ${esc(o.title)} — ${esc(o.text)}`, `Spur: ${esc(o.title)} — ${esc(o.text)}`);
      break;
    }
    case 'echoes': case 'tapes': {
      const got = ECHOES.filter(e => S.echoes[e.id]);
      addLogL('CMD', `echo tapes archived: ${got.length}/10.`, `Echo-Bänder archiviert: ${got.length}/10.`);
      if (!got.length) addLogL('CMD', 'none yet. look for bright ✦ glyphs, or pulse scan (R) and follow the pings.', 'Noch keine. Such helle ✦-Zeichen oder pulsscanne (R) und folge den Pings.');
      else got.forEach(e => addLogL('ECHO', `${pad2(ECHOES.indexOf(e) + 1)} · ${esc(txL(e.title, 'en'))}`, `${pad2(ECHOES.indexOf(e) + 1)} · ${esc(txL(e.title, 'de'))}`));
      if (got.length && got.length < 10) addLogL('CMD', `${10 - got.length} still out there. one of them is behind a wall with no door.`, `Noch ${10 - got.length} da draußen. Eins steckt hinter einer Wand ohne Tür.`);
      break;
    }
    case 'map': el.cmd.blur(); openMap(); break;
    case 'manual': el.cmd.blur(); openManual(); break;
    case 'versions':
      el.cmd.blur();
      if (typeof openVersionsModal === 'function') openVersionsModal();
      else addLogL('CMD', 'version browser not loaded.', 'Versionsbrowser nicht geladen.');
      break;
    case 'evolve':
      el.cmd.blur();
      if (typeof openEvolutionModal === 'function') openEvolutionModal(arg || '');
      else addLogL('CMD', 'evolution daemon not loaded.', 'Mutationsdaemon nicht geladen.');
      break;
    case 'new': case 'wipe':
      el.cmd.blur();
      debugNewRun();
      break;
    case 'whoami':
      addLogL('CMD', 'rook. courier, unlicensed. analog rig, strong grip. came out of the wall.', 'Rook. Kurier, ohne Lizenz. Analoges Rig, kräftiger Griff. Kam aus der Wand.');
      break;
    case 'about':
      addLogL('CMD', 'HALF//LIGHT v0.9.3 — a terminal-scale open world. Eight districts, five relays, eight jacks, ten tapes, three endings, endless mutations. No dependencies.',
                    'HALF//LIGHT v0.9.3 — eine Open World im Terminalformat. Acht Bezirke, fünf Relais, acht Jacks, zehn Bänder, drei Enden, endlose Mutationen. Keine Abhängigkeiten.');
      break;
    case 'clear': logs = []; renderLog(); break;
    case 'credits':
      addLogL('CMD', 'HALF//LIGHT — vanilla HTML, CSS, SVG and JavaScript. Type: IBM Plex Mono + VT323 (SIL OFL), HL Symbols (DejaVu subset).',
                    'HALF//LIGHT — pures HTML, CSS, SVG und JavaScript. Schriften: IBM Plex Mono + VT323 (SIL OFL), HL Symbols (DejaVu-Subset).');
      break;
    default:
      addLogL('CMD', `command not found: ${esc(c)}. try "help".`, `Befehl nicht gefunden: ${esc(c)}. Versuch "help".`);
      Sound.error();
  }
}

/* =========================================================================
   19 · INPUT — keyboard, touch, pointer routing
   ========================================================================= */
function isDirKey(k) { return Object.prototype.hasOwnProperty.call(KEY_DIR, k); }
function focusCmd() {
  if (mode !== 'play' || overlay) return;
  clearDirs(); el.cmd.focus({ preventScroll:true });
  setTimeout(() => { try { el.cmd.setSelectionRange(el.cmd.value.length, el.cmd.value.length); } catch (e) {} }, 0);
}
function releaseCmd() {
  if (document.activeElement === el.cmd) el.cmd.blur();
  el.cmdHint.textContent = T('STDOUT', 'AUSGABE');
  el.viewport.focus({ preventScroll:true });
}
window.addEventListener('keydown', e => {
  if (overlay) { handleOverlayKey(e); return; }
  const k = e.key.toLowerCase();
  if (mode === 'title') {
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (e.key === 'Enter' && !onButton) { e.preventDefault(); startGame(hasSave()); }
    else if (k === 'r' && hasSave()) { e.preventDefault(); startGame(true); }
    else if (k === 'n') { e.preventDefault(); debugNewRun(); }
    else if (k === 'h' || e.key === '?') { e.preventDefault(); openManual(); }
    return;
  }
  if (mode !== 'play') return;
  const ae = document.activeElement;
  if (ae === el.cmd) return; // cmd has its own listener
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === '/' ) { e.preventDefault(); focusCmd(); return; }
  if (e.key === '?') { e.preventDefault(); openManual(); return; }
  if (isDirKey(k)) {
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    pushDir('k:' + k, KEY_DIR[k]); return;
  }
  if (e.key === 'Shift') { shiftHeld = true; return; }
  if (e.repeat) return;
  switch (k) {
    case 'q': e.preventDefault(); doBlink(); break;
    case 'e': case ' ': e.preventDefault(); interact(); break;
    case 't': e.preventDefault(); showWarp(); break;
    case 'r': e.preventDefault(); triggerScan(); break;
    case 'm': e.preventDefault(); openMap(); break;
    case 'h': e.preventDefault(); openManual(); break;
    case 'v': e.preventDefault(); if (!overlay) openVersionsModal(); break;
    case 'n': e.preventDefault(); debugNewRun(); break;
    case 'escape': releaseCmd(); break;
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (e.key === 'Shift') { shiftHeld = false; return; }
  if (isDirKey(k)) popDir('k:' + k);
});
window.addEventListener('blur', () => { clearDirs(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearDirs(); scheduleSave(); } else { lastTs = performance.now(); } });
function scheduleSave() { if (mode === 'play') { try { saveGame(); } catch (e) {} } }
window.addEventListener('beforeunload', scheduleSave);

// command input
el.cmdForm.addEventListener('submit', e => {
  e.preventDefault();
  const val = el.cmd.value; el.cmd.value = '';
  if (val.trim()) executeCommand(val);
  // keep focus for rapid terminal commands
});
el.cmd.addEventListener('focus', () => { el.cmdHint.textContent = T('ESC TO RELEASE', 'ESC ZUM VERLASSEN'); clearDirs(); });
el.cmd.addEventListener('blur', () => { el.cmdHint.textContent = T('STDOUT', 'AUSGABE'); });
el.cmd.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); releaseCmd(); return; }
  if (e.key === 'ArrowUp') {
    if (!cmdHistory.length) return;
    e.preventDefault(); histIdx = Math.max(0, histIdx - 1); el.cmd.value = cmdHistory[histIdx] || '';
  } else if (e.key === 'ArrowDown') {
    if (!cmdHistory.length) return;
    e.preventDefault(); histIdx = Math.min(cmdHistory.length, histIdx + 1); el.cmd.value = cmdHistory[histIdx] || '';
  }
});

// overlay event routing
el.overlay.addEventListener('mousedown', e => { if (e.target === el.overlay) { /* click-outside is deliberately inert for story panels */ } });
el.overlayCard.addEventListener('click', e => {
  const b = e.target.closest('[data-choice]');
  if (!b || b.disabled || !overlay) return;
  const idx = Number(b.dataset.choice);
  const fn = overlay.handlers && overlay.handlers[idx];
  e.preventDefault();
  if (typeof fn === 'function') fn();
});
el.overlayCard.addEventListener('focusin', e => {
  const b = e.target.closest('.choice-btn, .warp-btn');
  el.overlayCard.querySelectorAll('.sel').forEach(x => { if (x !== b) x.classList.remove('sel'); });
  if (b) b.classList.add('sel');
});
el.overlayCard.addEventListener('mousedown', e => {
  // keep focus from jumping to the card and losing selection on scrollbar clicks
  if (e.target === el.overlayCard) e.preventDefault();
});

// viewport click / helper buttons
el.viewport.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  if (document.activeElement === el.cmd) releaseCmd();
});
el.vpPrompt.addEventListener('click', () => interact());
el.log.addEventListener('click', () => { if (mode === 'play' && !overlay && document.activeElement !== el.cmd) focusCmd(); });
el.btnSound.addEventListener('click', () => { toggleSound(); el.btnSound.blur(); });
el.btnLang.addEventListener('click', () => { el.btnLang.blur(); setLang(LANG === 'de' ? 'en' : 'de'); });
el.btnEvolve.addEventListener('click', () => { el.btnEvolve.blur(); if (mode === 'play' && !overlay) openVersionsModal(); });
if (el.titleLang) el.titleLang.addEventListener('click', () => { el.titleLang.blur(); setLang(LANG === 'de' ? 'en' : 'de'); });
el.btnMap.addEventListener('click', () => { el.btnMap.blur(); if (mode === 'play' && !overlay) openMap(); });
el.btnHelp.addEventListener('click', () => { el.btnHelp.blur(); if (!overlay && (mode === 'play' || mode === 'title')) openManual(); });
el.btnStart.addEventListener('click', () => { el.btnStart.blur(); startGame(false); });
el.btnResume.addEventListener('click', () => { el.btnResume.blur(); startGame(true); });
el.btnHowto.addEventListener('click', () => { el.btnHowto.blur(); openManual(); });

// touch controls
const touchPtrs = new Map();
function endTouchPointer(e) {
  popDir('p:' + e.pointerId);
  const b = touchPtrs.get(e.pointerId);
  if (b) b.classList.remove('on');
  touchPtrs.delete(e.pointerId);
}
function bindTouchButton(btn) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    if (touchPtrs.has(e.pointerId)) touchPtrs.get(e.pointerId).classList.remove('on');
    touchPtrs.set(e.pointerId, btn);
    btn.classList.add('on');
    pushDir('p:' + e.pointerId, btn.dataset.move);
  });
}
document.querySelectorAll('.dpad button').forEach(bindTouchButton);
window.addEventListener('pointerup', endTouchPointer);
window.addEventListener('pointercancel', endTouchPointer);
window.addEventListener('pointerleave', endTouchPointer);
el.tBlink.addEventListener('pointerdown', e => { e.preventDefault(); doBlink(); });
el.tJack.addEventListener('pointerdown', e => { e.preventDefault(); interact(); });
el.tWarp.addEventListener('pointerdown', e => { e.preventDefault(); showWarp(); });
el.tScan.addEventListener('pointerdown', e => { e.preventDefault(); triggerScan(); });

/* =========================================================================
   20 · SELF-MODIFICATION CLIENT + EXTENSION API
   ========================================================================= */
const AUTO_STORAGE_KEY = 'halflight.autoevo.v1';
function defaultAutoState() {
  return { cooldownUntil: 0, lastEvolveAt: 0, lastQuestionAt: 0, pending: null, rolls: 0, accepted: 0, declined: 0 };
}
function loadAutoState() {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTO_STORAGE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return defaultAutoState();
    const base = defaultAutoState();
    return {
      cooldownUntil: Number(raw.cooldownUntil) || 0,
      lastEvolveAt: Number(raw.lastEvolveAt) || 0,
      lastQuestionAt: Number(raw.lastQuestionAt) || 0,
      rolls: Number(raw.rolls) || 0,
      accepted: Number(raw.accepted) || 0,
      declined: Number(raw.declined) || 0,
      pending: raw.pending && typeof raw.pending === 'object' && typeof raw.pending.kind === 'string' ? raw.pending : null,
    };
  } catch (e) { return defaultAutoState(); }
}
const EVO = {
  manifest: (typeof window.__HL_EVOLUTION === 'object' && window.__HL_EVOLUTION) || null,
  version: 0, autoOn: true, autoState: defaultAutoState(), autoRng: Math.random, autoQuestionTimer: 0,
  busy: false, run: null,
  history: [], online: null, status: null, offlineNoticed: false,
};
EVO.version = Math.max(0, Number(EVO.manifest && EVO.manifest.version) || 0);
EVO.autoState = loadAutoState();
try { EVO.autoOn = localStorage.getItem('hl.evoAuto') !== '0'; } catch (e) {}
if (EVO.manifest && Array.isArray(EVO.manifest.lineage)) EVO.history = EVO.manifest.lineage.slice();
function saveAutoState() { try { localStorage.setItem(AUTO_STORAGE_KEY, JSON.stringify(EVO.autoState)); } catch (e) {} }
function setAutoOn(on) {
  EVO.autoOn = !!on;
  try { localStorage.setItem('hl.evoAuto', EVO.autoOn ? '1' : '0'); } catch (e) {}
  if (!EVO.autoOn && EVO.autoState) {
    EVO.autoState.pending = null;
    cancelPendingEvolution();
    saveAutoState();
  }
  return EVO.autoOn;
}
const EVO_LISTENERS = new Map();
function evoOn(evt, fn) {
  if (typeof fn !== 'function') return () => {};
  let set = EVO_LISTENERS.get(evt);
  if (!set) { set = new Set(); EVO_LISTENERS.set(evt, set); }
  set.add(fn);
  // Mutation scripts are injected after init(); on ?evo=1 resume, 'start' has already fired.
  // Replay it once so late listeners activate instead of silently waiting for a second start.
  if (evt === 'start' && mode === 'play') {
    setTimeout(() => {
      if (!set.has(fn)) return;
      try { fn({ resume: true, replay: true, version: EVO.version }); }
      catch (e) { console.error('[EVO listener start replay]', e); }
    }, 60);
  }
  return () => set.delete(fn);
}
function evoOnce(evt, fn) { const off = evoOn(evt, d => { off(); fn(d); }); return off; }
function evoEmit(evt, data) {
  const set = EVO_LISTENERS.get(evt); if (!set) return;
  for (const fn of [...set]) { try { fn(data); } catch (e) { console.error('[EVO listener ' + evt + ']', e); } }
}
function evoLineLabel(v = EVO.version) { return v > 0 ? '_v' + v : T('seed', 'Seed'); }
function evoNextVersion() {
  const srv = EVO.status && Number.isInteger(EVO.status.nextVersion) ? EVO.status.nextVersion : 0;
  return Math.max(EVO.version + 1, srv, 1);
}
function evoSummaryOf(h) { if (!h) return { en: '', de: '' }; if (h.summary) return { en: h.summary.en || h.summary.de || '', de: h.summary.de || h.summary.en || '' }; return { en: h.summary_en || h.summary_de || '', de: h.summary_de || h.summary_en || '' }; }
function evoSummaryLine(h) { const s = evoSummaryOf(h); return LANG === 'de' ? (s.de || s.en) : (s.en || s.de); }
function evoApiRoot() {
  if (location.protocol === 'file:') return null;
  let p = location.pathname;
  const m = p.match(/^(.*?)\/_v\d+\/(?:index\.html)?$/);
  if (m) p = m[1] + '/'; else p = p.replace(/[^/]*$/, '');
  if (!p.endsWith('/')) p += '/';
  return location.origin + p;
}
function evoApiUrl() { const r = evoApiRoot(); return r ? new URL('api/evolve', r).href : null; }
async function evoCall(payload, timeoutMs = 20000) {
  const url = evoApiUrl();
  if (!url) { const e = new Error('offline'); e.offline = true; throw e; }
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res;
    try { res = await fetch(url, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal }); }
    catch (e) {
      if (e && e.name === 'AbortError') { const te = new Error('timeout'); te.timeout = true; throw te; }
      const oe = new Error('network unreachable'); oe.offline = true; throw oe;
    }
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch (e) {}
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && (data.error || data.message)) || ('HTTP ' + res.status));
      err.status = res.status; err.busy = res.status === 409;
      if (!data || res.status === 404 || res.status === 405 || res.status === 501) err.offline = true;
      throw err;
    }
    return data;
  } finally { clearTimeout(to); }
}
function evoSnapshot() {
  const d = districtAt(S.player.x, S.player.y);
  return {
    version: EVO.version, lang: LANG, district: d ? d.id : 'unknown',
    relays: activeRelayCount(), echoes: echoCount(), side: S.flags.side,
    ending: S.flags.ended || 'none', credits: S.credits, integrity: Math.round(S.integrity),
    elapsed: Math.round(S.elapsed),
  };
}
function evoTriggerBrief(trigger) {
  const briefs = {
    manual: ['The courier manually invoked the mutation daemon from the terminal. Make a decisive, self-contained creative rewrite.', 'Der Kurier hat den Mutationsdaemon von Hand aus dem Terminal aufgerufen. Mach einen entschlossenen, eigenständigen kreativen Umbau.'],
    first_relay: ['The first carrier relay just came online. A spark of returning power should visibly and unmistakably rewrite something about the city.', 'Das erste Trägerrelais ist gerade online gegangen. Ein Funke zurückkehrender Macht soll sichtbar und unverkennbar etwas an der Stadt umschreiben.'],
    all_relays: ['All five carrier relays are now online. The grid is overcharged; push the city into a bigger, stranger regime and make the new rule felt immediately.', 'Alle fünf Trägerrelais sind jetzt online. Das Netz ist überladen; treib die Stadt in einen größeren, seltsameren Zustand und lass die neue Regel sofort spürbar werden.'],
    side_done: ['The courier delivered Mama Volt\'s warm noodles to K-0 on Pier 9. Honour this small human kindness with something warm, tender or uncannily gentle.', 'Der Kurier hat Mama Volts warme Nudeln zu K-0 an Pier 9 gebracht. Ehre diese kleine menschliche Güte mit etwas Warmem, Zartem oder unheimlich Sanftem.'],
    all_tapes: ['All ten echo tapes are recovered. Memory is flooding Vesper-9; let it bleed into the presentation and reward the archive.', 'Alle zehn Echo-Bänder sind geborgen. Erinnerung flutet Vesper-9; lass sie in die Darstellung einsickern und belohne das Archiv.'],
    ending_open: ['The player chose OPEN FEED: the city broadcasts everything raw and remembers itself. Rewrite reality as a loud, awakened afterglow of that choice, while keeping the world explorable.', 'Die Spielerin hat OFFENEN KANAL gewählt: Die Stadt sendet alles roh und erinnert sich selbst. Schreib die Realität als lautes, erwachtes Nachglühen dieser Wahl um und halte die Welt bespielbar.'],
    ending_deal: ['The player took Meridian\'s deal: the city went quiet, clean and profitable. Rewrite reality as a beautiful, unsettling, sterile afterglow of that choice, while keeping the world explorable.', 'Die Spielerin hat Meridians Deal angenommen: Die Stadt wurde still, sauber und profitabel. Schreib die Realität als schönes, verstörendes, steriles Nachglühen dieser Wahl um und halte die Welt bespielbar.'],
    ending_true: ['The player played all ten tapes: Vesper-9 is half dark, half blazing, wholly awake. Rewrite reality as a singing, flickering afterglow of that choice, while keeping the world explorable.', 'Die Spielerin hat alle zehn Bänder gespielt: Vesper-9 ist halb dunkel, halb lodernd, ganz wach. Schreib die Realität als singendes, flackerndes Nachglühen dieser Wahl um und halte die Welt bespielbar.'],
    auto_relay: ['A random pulse answered the player switching on a carrier relay. Add or advance a person, faction, rumor or quest consequence tied to that relay and its district — story over visual relay/rain effects.', 'Ein Zufallsimpuls hat auf das Aktivieren eines Trägerrelais reagiert. Bring eine Person, Fraktion, ein Gerücht oder eine Quest-Folge ins Spiel, die an dieses Relais und seinen Bezirk gebunden ist – Geschichte statt Relais- oder Regeneffekten.'],
    auto_echo: ['A random pulse answered the player recovering an echo tape. Let the memory reveal a new clue, character, dialogue hook or follow-up quest — story over static effects.', 'Ein Zufallsimpuls hat auf ein geborgenes Echo-Band reagiert. Lass die Erinnerung einen neuen Hinweis, Charakter, Gesprächsanlass oder Folgeauftrag enthüllen – Geschichte statt Rauscheffekten.'],
    auto_side: ['A random pulse answered the player completing the noodle delivery. Follow up with a new small quest, character beat or consequence involving Mama Volt, K-0 or the docks.', 'Ein Zufallsimpuls hat auf die Nudellieferung reagiert. Knüpfe einen neuen kleinen Auftrag, Charaktermoment oder eine Folge an, in der es um Mama Volt, K-0 oder die Docks geht.'],
    auto_dialogue: ['A random pulse answered a conversation the player just had. Extend that person/place with a new story lead, follow-up question, relationship shift or new character to find.', 'Ein Zufallsimpuls hat auf ein Gespräch des Spielers reagiert. Erweitere diese Person oder diesen Ort um einen neuen Handlungsfaden, eine Anschlussfrage, eine Beziehungsverschiebung oder einen neuen Charakter.'],
    auto_district: ['A random pulse answered the player entering a district. Give that place a new story hook, local character, rumor or quest lead rooted in the district.', 'Ein Zufallsimpuls hat auf das Betreten eines Bezirks reagiert. Gib diesem Ort einen neuen Handlungsfaden, eine örtliche Figur, ein Gerücht oder einen Quest-Hinweis, der im Bezirk verwurzelt ist.'],
    auto_ending: ['A random pulse answered the player reaching an ending. Add a post-ending epilogue beat, character reaction or new story thread while keeping the city explorable.', 'Ein Zufallsimpuls hat auf das Ende des Spielers reagiert. Füge einen Epilog-Moment, eine Charakterreaktion oder einen neuen Handlungsfaden hinzu, während die Stadt bespielbar bleibt.'],
  };
  const b = briefs[trigger] || ['The city glitches and asks to be rewritten in a new image.', 'Die Stadt glitcht und bittet darum, in einem neuen Bild umgeschrieben zu werden.'];
  return LANG === 'de' ? b[1] : b[0];
}
function buildMutationPrompt(trigger, directive = '') {
  const snap = evoSnapshot();
  const hist = EVO.history.length
    ? EVO.history.map(h => `_v${h.version} ${h.name || '?'} — ${evoSummaryLine(h)}`).join(' | ')
    : 'none yet (this is the first mutation)';
  const dir = String(directive || '').trim();
  return [
    'MUTATION REQUEST // ' + trigger + ' (' + (trigger === 'manual' ? 'manual' : (String(trigger).startsWith('auto_') ? 'random auto-pulse' : 'milestone')) + ')',
    'HALF//LIGHT v0.9.3 — self-modifying terminal open world. Current build: ' + evoLineLabel() + '. Next build: _v' + evoNextVersion() + '/index.html, cumulative over earlier mutations, with the saved player state resumed.',
    'Language: ' + (LANG === 'de' ? 'German (Deutsch) — summary_de and ticker_de must be idiomatic German; visible text added by the mutation must respect window.HALF_LIGHT_EVO.lang via pick(en, de).' : 'English — summary_en and ticker_en in English; visible text added by the mutation must respect window.HALF_LIGHT_EVO.lang via pick(en, de).'),
    'Player state: district ' + snap.district + '; ' + snap.relays + '/5 relays online; ' + snap.echoes + '/10 echo tapes; side job ' + snap.side + '/2; ending ' + snap.ending + '; credits ' + snap.credits + '; integrity ' + snap.integrity + '; elapsed ' + snap.elapsed + 's.',
    'Trigger brief: ' + evoTriggerBrief(trigger),
    'Narrative goal: evolve the story, not the light show. Add or advance at least one quest/objective, character/NPC voice, dialogue branch, rumor/lead, relationship/faction consequence or story reaction tied to the player and the trigger. Reuse existing UI (log, toast, compact dismissible modal using existing styles); no persistent HUD panels, fullscreen/particle/rain layers, continuous CSS animations or timers. Persist custom quest state in E.state.flags.<uniqueKey> (plain JSON; saved in localStorage by the base game). Keep total CSS+JS compact (2-6 KB typical).',
    dir ? 'User directive (honour it strongly and make it the centre of the mutation): "' + dir + '"' : 'User directive: none — write the next story beat / character / quest in the direction of the existing lineage.',
    'Lineage: ' + hist,
    'Return ONLY one JSON object, no markdown fences, with exactly these keys:',
    '{"name":"short uppercase mutation name","summary_en":"one sentence","summary_de":"one sentence in natural German","ticker_en":"short topbar ticker","ticker_de":"short German ticker","css":"CSS appended to the new build","js":"plain browser JS run after boot"}',
    'Constraints: name <= 32 chars; summaries <= 220 chars; tickers <= 90 chars; css <= 5000 chars; js <= 9000 chars (story mutations must include js). No external network requests, storage access, navigation, eval, new Function, setInterval, or requestAnimationFrame. CSS must not use @import or url(); avoid @keyframes/animation loops. JS runs inside try/catch after the game boots and should use window.HALF_LIGHT_EVO (on(event, fn), once, pick(en, de), log(html, tag, cls), toast(html, kind, ms), addStyle(id, css), removeStyle(id), addOverlay(id, html), removeOverlay(id), state, lang, version, manifest, api.district, api.relays, api.echoes, api.viewport, api.grid). Events include ready, start, district, relay, echo, side, ending, blink, warp, scan, dialogue, interact, overlay, langchange, autoPrompt, evolutionStart, evolutionError, evolutionUnavailable. Initialization must work on /_vN/?evo=1 immediately: do NOT read state.district (use api.district) or Number(state.relays/echoes) (use api.relays/api.echoes). Keep the city fully playable and saved state intact. Make the mutation a clear story/quest/character change: reachable through existing people/places/events, readable EN/DE, no persistent HUD panels, no fullscreen/particle/rain layers, no continuous timers or animations; store custom quest flags under state.flags.<uniqueKey>.',
  ].join('\n');
}

function evoOfflineNotice() {
  if (EVO.offlineNoticed) return;
  EVO.offlineNoticed = true;
  addLogL('EVO', 'Mutation daemon offline — serve this folder with <code>node server.mjs</code> to let the city rewrite itself.',
                  'Mutationsdaemon offline — starte diesen Ordner mit <code>node server.mjs</code>, damit die Stadt sich selbst umschreiben kann.');
  showToastL('EVO DAEMON OFFLINE // node server.mjs', 'EVO-DAEMON OFFLINE // node server.mjs', 'warn', 3200);
  evoEmit('evolutionUnavailable', {});
}
const AUTO_CHANCE = { relay: 0.32, echo: 0.24, side: 0.50, dialogue: 0.16, district: 0.09, ending: 0.55 };
const AUTO_MIN_GAP_MS = 120000;
function maybeAutoEvolve(kind, info = {}) {
  if (mode !== 'play' || !EVO.autoOn || location.protocol === 'file:' || EVO.busy || EVO.run) return false;
  const st = EVO.autoState, now = Date.now();
  if (st.pending) return false;
  if (overlay && overlay.type === 'auto-question') return false;
  if (now < (st.cooldownUntil || 0)) return false;
  if (now - (st.lastEvolveAt || 0) < AUTO_MIN_GAP_MS) return false;
  const chance = Object.prototype.hasOwnProperty.call(AUTO_CHANCE, kind) ? AUTO_CHANCE[kind] : 0.10;
  if (EVO.autoRng() >= chance) return false;
  st.pending = { kind, trigger: 'auto_' + kind, info: info || {}, at: now };
  st.cooldownUntil = now + 30000;
  st.lastQuestionAt = now;
  st.rolls = (st.rolls || 0) + 1;
  saveAutoState();
  evoEmit('autoPrompt', { kind, trigger: st.pending.trigger });
  scheduleAutoQuestion(260);
  return true;
}
function cancelPendingEvolution() {
  clearTimeout(EVO.autoQuestionTimer);
  EVO.autoQuestionTimer = 0;
}
function scheduleAutoQuestion(delay = 260) {
  clearTimeout(EVO.autoQuestionTimer);
  EVO.autoQuestionTimer = setTimeout(openPendingAutoQuestion, delay);
}
function openPendingAutoQuestion() {
  EVO.autoQuestionTimer = 0;
  if (!EVO.autoOn) { if (EVO.autoState.pending) { EVO.autoState.pending = null; saveAutoState(); } return; }
  const q = EVO.autoState.pending;
  if (!q || mode !== 'play' || overlay || EVO.busy || EVO.run || location.protocol === 'file:') return;
  openAutoQuestion(q);
}
function autoQuestionCopy(q) {
  const info = q.info || {};
  switch (q.kind) {
    case 'relay': {
      const r = RELAY[info.id], rn = r ? txL(r.name, LANG) : (info.id || 'relay');
      return {
        title: L('THE RELAY ANSWERS BACK', 'DAS RELAIS ANTWORTET'),
        body: L(`Carrier ${info.count || 1}/5 (${rn}) just woke under your hand. The grid is listening to what you do next. Should Vesper-9 rewrite itself around this small spark?`,
                `Träger ${info.count || 1}/5 (${rn}) ist gerade unter deiner Hand aufgewacht. Das Netz hört, was du als Nächstes tust. Soll sich Vesper-9 um diesen kleinen Funken herum neu schreiben?`),
      };
    }
    case 'echo': {
      const e = ECHOES.find(x => x.id === info.id), et = e ? txL(e.title, LANG) : (info.id || 'echo');
      return {
        title: L('THE TAPE IS STILL WARM', 'DAS BAND IST NOCH WARM'),
        body: L(`Echo ${info.count || 1}/10 — “${et}” — is playing behind your eyes. Let the recovered memory leak into the city and change it?`,
                `Echo ${info.count || 1}/10 — „${et}“ — spielt hinter deinen Augen. Soll die geborgene Erinnerung in die Stadt sickern und sie verändern?`),
      };
    }
    case 'side':
      return {
        title: L('A SMALL WARMTH IN THE GRID', 'EINE KLEINE WÄRME IM NETZ'),
        body: L('K-0 has the noodles and the city noticed. Do you let that small kindness rewrite something nearby?',
                'K-0 hat die Nudeln, und die Stadt hat es bemerkt. Lässt du diese kleine Güte etwas in der Nähe verändern?'),
      };
    case 'dialogue': {
      const who = info.name || L('a local', 'einen Bewohner');
      return {
        title: L('A NAME STAYS IN THE STATIC', 'EIN NAME BLEIBT IM RAUSCHEN'),
        body: L(`You spoke with ${who}. The static caught the shape of the conversation. Should Vesper-9 dream it into a new layer?`,
                `Du hast mit ${who} gesprochen. Das Rauschen hat die Form des Gesprächs behalten. Soll Vesper-9 es zu einer neuen Schicht verträumen?`),
      };
    }
    case 'district': {
      const d = DISTRICT[info.id], dn = d ? txL(d.name, LANG) : (info.id || 'district');
      return {
        title: L('THE STREET NOTICES YOU', 'DIE STRASSE BEMERKT DICH'),
        body: L(`${dn} feels you standing here. Let this district answer you with a new face?`,
                `${dn} spürt, dass du hier stehst. Soll dir dieser Bezirk mit einem neuen Gesicht antworten?`),
      };
    }
    case 'ending': {
      const ek = { open: ['open feed', 'Offener Kanal'], deal: ["Meridian's deal", 'Meridians Deal'], true: ['true ending', 'Wahres Ende'] }[info.kind] || [String(info.kind || 'unknown'), String(info.kind || 'unbekannt')];
      return {
        title: L('THE CITY HEARD YOUR ENDING', 'DIE STADT HAT DEIN ENDE GEHÖRT'),
        body: L(`You reached the ${ek[0]} ending. Should the afterglow rewrite itself around that choice?`,
                `Du hast das Ende „${ek[1]}“ erreicht. Soll sich das Nachglühen um diese Wahl herum neu schreiben?`),
      };
    }
    default:
      return { title: L('THE CITY SHIVERS', 'DIE STADT SCHAUDERT'), body: L('Something you did got the city’s attention. Let it rewrite itself?', 'Etwas, das du getan hast, hat die Aufmerksamkeit der Stadt erregt. Soll sie sich neu schreiben?') };
  }
}
function autoDirective(q) {
  const info = q.info || {};
  let act = '';
  if (q.kind === 'relay') act = `switched on carrier relay ${info.id || '?'} (${info.count || 1}/5)`;
  else if (q.kind === 'echo') { const e = ECHOES.find(x => x.id === info.id); act = `recovered echo tape ${info.count || 1}/10${e ? ' "' + txL(e.title, 'en') + '"' : ''}`; }
  else if (q.kind === 'side') act = 'completed the noodle side job with K-0';
  else if (q.kind === 'dialogue') act = `spoke with ${info.name || 'a local'}`;
  else if (q.kind === 'district') { const d = DISTRICT[info.id]; act = `entered ${d ? d.name.en : (info.id || 'a district')}`; }
  else if (q.kind === 'ending') act = `reached the ${info.kind || 'unknown'} ending`;
  else act = 'did something the city noticed';
  return `Narrative auto-evolution accepted by the player after they ${act}. Add or advance a story thread: introduce a new quest/objective, character or NPC voice, dialogue branch, rumor or consequence tied directly to this moment and the people/places involved. Prefer story content and dialogue over visual effects, HUD widgets, weather, particles or animations; keep the layer lightweight and fast.`.slice(0, 400);
}
function openAutoQuestion(q) {
  const c = autoQuestionCopy(q);
  const html = modalShell('evo://auto-ask', L('RANDOM PULSE', 'ZUFALLSIMPULS'), `<div class="evo-request evo-ask">
    <div class="evo-kicker">${L('AUTO-EVOLVE // THE CITY ASKS', 'AUTO-EVOLVE // DIE STADT FRAGT')}</div>
    <h2 class="evo-title">${esc(c.title)}</h2>
    <p class="evo-lede">${esc(c.body)}</p>
    <div class="evo-ask-meta">${L('Chance-based prompt triggered by your action', 'Zufallsimpuls ausgelöst durch deine Aktion')} · <code>${esc(q.trigger)}</code></div>
    <div class="choices">
      ${choiceBtn(0, L('LET IT REWRITE THE CITY', 'LASS DIE STADT SICH NEU SCHREIBEN'), 'primary')}
      ${choiceBtn(1, L('NOT YET — KEEP THIS CITY', 'NOCH NICHT — DIESE STADT BEHALTEN'))}
    </div>
  </div>`);
  openOverlay({ type:'auto-question', html, closable:false, ariaLabel:L('Auto-evolution question', 'Auto-Evolution-Frage'), handlers:[
    () => {
      const qq = EVO.autoState.pending || q;
      EVO.autoState.pending = null; EVO.autoState.accepted = (EVO.autoState.accepted || 0) + 1;
      const now = Date.now(); EVO.autoState.lastEvolveAt = now; EVO.autoState.cooldownUntil = now + 180000;
      saveAutoState();
      startEvolution(qq.trigger || ('auto_' + qq.kind), { auto: true, directive: autoDirective(qq) });
    },
    () => {
      EVO.autoState.pending = null; EVO.autoState.declined = (EVO.autoState.declined || 0) + 1;
      EVO.autoState.cooldownUntil = Date.now() + 60000 + Math.floor(EVO.autoRng() * 60000);
      saveAutoState();
      closeOverlay();
      showToastL('THE CITY EXHALES // NOT YET', 'DIE STADT ATMET AUS // NOCH NICHT', '', 2600);
      addLogL('EVO', 'Auto-evolution declined. The city keeps its shape for now.', 'Auto-Evolution abgelehnt. Die Stadt behält vorerst ihre Form.');
    },
  ] });
}

function startEvolution(trigger, opts = {}) {
  if (EVO.busy) return;
  EVO.busy = true;
  clearDirs();
  if (EVO.autoState && EVO.autoState.pending) { EVO.autoState.pending = null; saveAutoState(); }
  if (EVO.autoState) { const now0 = Date.now(); EVO.autoState.lastEvolveAt = now0; EVO.autoState.cooldownUntil = now0 + 180000; saveAutoState(); }
  try { saveGame(); } catch (e) {}
  const directive = String(opts.directive || '').trim().slice(0, 400);
  const auto = !!opts.auto;
  const prompt = buildMutationPrompt(trigger, directive);
  const snapshot = evoSnapshot();
  if (EVO.run && EVO.run.spin) clearInterval(EVO.run.spin);
  const run = { trigger, auto, directive, prompt, snapshot, lines: [], started: performance.now(), done: false, error: null, spin: null, timer: null };
  EVO.run = run;
  const label = trigger.replace(/_/g, ' ');
  const html = `<div class="modal-head">${winDots()}<span class="mh-path">evo://compile/${esc(trigger)}</span><span class="mh-right">${evoLineLabel()} → _v${evoNextVersion()}</span></div>
    <div class="evo-run">
      <div class="evo-run-head"><div class="evo-title">${L('REWRITING THE CITY', 'DIE STADT WIRD NEU GESCHRIEBEN')}</div><div class="evo-progress"><span class="evo-spin"></span><span id="evo-elapsed">0.0s</span></div></div>
      <div class="evo-log" id="evo-log" aria-live="polite"></div>
      <div class="evo-run-foot" id="evo-run-foot">${L('Do not close this tab. The daemon is writing the next build.', 'Lass diesen Tab offen. Der Daemon schreibt den nächsten Build.')}</div>
    </div>`;
  openOverlay({ type:'evo-run', html, handlers: [], closable:false, ariaLabel:L('Self-modification in progress', 'Selbstmodifikation läuft') });
  const push = (en, de, cls = '') => { run.lines.push({ en, de, cls }); evoRefreshRun(); };
  push('&gt; socket .................. <span class="evo-ok">' + esc(evoApiUrl() || 'file:// offline') + '</span>');
  push('&gt; trigger ................. <strong>' + esc(label) + '</strong> <span class="dim">(' + (auto ? L('random auto-pulse', 'zufälliger Auto-Impuls') : L('manual request', 'manueller Auftrag')) + ')</span>');
  push('&gt; lineage ................. ' + evoLineLabel() + ' → <strong>_v' + evoNextVersion() + '</strong>');
  push('&gt; state ................... ' + snapshot.relays + '/5 ' + L('relays', 'Relais') + ' · ' + snapshot.echoes + '/10 ' + L('echoes', 'Echos') + ' · ' + snapshot.credits + 'c');
  push('&gt; directive ............... ' + (directive ? '<strong>' + esc(directive) + '</strong>' : '<span class="dim">' + L('none — follow the prompt', 'keine – dem Impuls folgen') + '</span>'));
  push('&gt; invoking <strong>' + esc((EVO.status && EVO.status.model) || 'opencode-go/deepseek-v4.1-flash') + '</strong> ...');
  const flavor = [
    ['compressing skyline into a single request ...', 'Skyline wird zu einer einzigen Anfrage komprimiert ...'],
    ['the city is dreaming in another process ...', 'die Stadt träumt gerade in einem anderen Prozess ...'],
    ['negotiating with the mutation daemon ...', 'Verhandlung mit dem Mutationsdaemon ...'],
    ['reality buffer at 63% ... 71% ...', 'Realitätspuffer bei 63 % ... 71 % ...'],
    ['waiting for the next draft of Vesper-9 ...', 'warte auf den nächsten Entwurf von Vesper-9 ...'],
  ];
  let fi = 0;
  run.spin = setInterval(() => {
    if (EVO.run !== run || run.done) return;
    const ta = document.getElementById('evo-elapsed'); if (ta) ta.textContent = ((performance.now() - run.started) / 1000).toFixed(1) + 's';
    if (fi < 90) { const f = flavor[fi % flavor.length]; push('&gt; ' + esc(f[0]), '&gt; ' + esc(f[1]), 'dim'); fi++; }
  }, 2600);
  evoEmit('evolutionStart', { trigger, auto, directive });
  (async () => {
    try {
      const data = await evoCall({ action:'evolve', trigger, lang: LANG, prompt, directive, context: snapshot }, 960000);
      run.done = true; if (run.spin) clearInterval(run.spin);
      const nm = data.name || 'mutation';
      const sum = LANG === 'de' ? (data.summary_de || data.summary_en || '') : (data.summary_en || data.summary_de || '');
      push('&gt; mutation received: <strong>' + esc(nm) + '</strong>');
      if (sum) push('&gt; <span class="evo-quote">' + esc(sum) + '</span>');
      push('&gt; wrote <strong>' + esc(data.dir) + '/index.html</strong> · ' + (data.mock ? 'mock daemon' : esc(data.model || 'model')) + ' · ' + ((data.elapsedMs || 0) / 1000).toFixed(1) + 's', '', 'evo-ok');
      push('&gt; <strong>' + L('redirecting', 'leite weiter') + ' → ' + esc(data.dir) + '/?evo=1</strong>');
      const foot = document.getElementById('evo-run-foot'); if (foot) foot.textContent = L('Build written. State saved. Jumping into the new city…', 'Build geschrieben. Spielstand gesichert. Sprung in die neue Stadt…');
      try { saveGame(); } catch (e) {}
      const root = evoApiRoot();
      if (!root) throw new Error('cannot resolve version URL');
      const target = new URL(data.dir + '/?evo=1', root).href;
      run.timer = setTimeout(() => { try { saveGame(); } catch (e) {} window.location.href = target; }, 1200);
    } catch (err) {
      run.done = true; run.error = err || new Error('unknown error'); if (run.spin) clearInterval(run.spin);
      EVO.busy = false;
      push('&gt; <span class="evo-err">' + esc(run.error.message || 'error') + '</span>', '', 'evo-err');
      push('&gt; ' + esc(L('mutation aborted — the city stays as it is.', 'Mutation abgebrochen – die Stadt bleibt, wie sie ist.')), '', 'dim');
      evoRefreshRun(true);
      evoEmit('evolutionError', { trigger, error: run.error.message || 'error' });
    }
  })();
}
function evoRefreshRun(errorMode = false) {
  const run = EVO.run; if (!run) return;
  const log = document.getElementById('evo-log');
  if (log) {
    log.innerHTML = run.lines.map(l => `<div class="evo-line ${l.cls || ''}">${LANG === 'de' ? (l.de || l.en) : (l.en || l.de)}</div>`).join('');
    log.scrollTop = log.scrollHeight;
  }
  if (!errorMode) return;
  const foot = document.getElementById('evo-run-foot');
  if (!foot || !overlay || overlay.type !== 'evo-run') return;
  const err = run.error || {};
  const detail = err.offline
    ? L('The mutation daemon is offline. Serve this folder with <code>node server.mjs</code> and try again.', 'Der Mutationsdaemon ist offline. Starte diesen Ordner mit <code>node server.mjs</code> und versuch es noch einmal.')
    : err.timeout ? L('The daemon took too long to answer.', 'Der Daemon hat zu lange nicht geantwortet.')
    : err.busy ? L('Another mutation is already being compiled. Wait a moment.', 'Eine andere Mutation wird bereits kompiliert. Warte einen Moment.')
    : esc(err.message || L('Unknown daemon error.', 'Unbekannter Daemon-Fehler.'));
  foot.innerHTML = `<div class="evo-error">${detail}</div>
    <div class="choices evo-error-actions">
      ${choiceBtn(0, L('RETRY', 'NOCHMAL'), 'primary')}
      ${choiceBtn(1, L('KEEP PLAYING', 'WEITERSPIELEN'))}
    </div>`;
  overlay.handlers = [
    () => startEvolution(run.trigger, { auto: run.auto, directive: run.directive }),
    () => { EVO.run = null; closeOverlay(); },
  ];
  const first = foot.querySelector('[data-choice="0"]'); if (first) first.focus({ preventScroll:true });
}

function updateEvoPreview() {
  const ta = document.getElementById('evo-directive'), pv = document.getElementById('evo-prompt-preview');
  if (!ta || !pv) return;
  pv.textContent = buildMutationPrompt('manual', ta.value);
}
function evoHistoryHtml() {
  return EVO.history.length
    ? EVO.history.slice(-8).map(h => `<div class="evo-hist-row"><span>_v${h.version}</span><strong>${esc(h.name || '?')}</strong><em>${esc(evoSummaryLine(h))}</em></div>`).join('')
    : `<div class="evo-hist-empty">${L('Seed build — no mutations yet.', 'Seed-Build – noch keine Mutationen.')}</div>`;
}
function evoRootUrl() {
  const api = evoApiRoot();
  if (api) return api;
  const href = location.href.split('?')[0].split('#')[0];
  return /\/_v\d+\//.test(href) ? new URL('../', href).href : new URL('./', href).href;
}
function evoVersionHref(v) {
  const root = evoRootUrl();
  if (location.protocol === 'file:') return new URL(v > 0 ? `_v${v}/index.html?evo=1` : 'index.html?evo=1', root).href;
  return new URL(v > 0 ? `_v${v}/?evo=1` : 'index.html?evo=1', root).href;
}
function evoVersionDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  try { return d.toLocaleString(LANG === 'de' ? 'de-DE' : 'en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return String(iso).slice(0, 16).replace('T', ' '); }
}
function evoTriggerLabel(trigger) {
  const map = {
    manual: ['manual rewrite', 'manueller Umbau'],
    first_relay: ['milestone · first relay', 'Meilenstein · erstes Relais'],
    all_relays: ['milestone · all relays', 'Meilenstein · alle Relais'],
    side_done: ['milestone · side job', 'Meilenstein · Nebenjob'],
    all_tapes: ['milestone · all tapes', 'Meilenstein · alle Bänder'],
    ending_open: ['milestone · ending open', 'Meilenstein · Ende offen'],
    ending_deal: ['milestone · ending deal', 'Meilenstein · Ende Deal'],
    ending_true: ['milestone · ending true', 'Meilenstein · Ende wahr'],
    auto_relay: ['random pulse · relay', 'Zufallsimpuls · Relais'],
    auto_echo: ['random pulse · echo', 'Zufallsimpuls · Echo'],
    auto_side: ['random pulse · side job', 'Zufallsimpuls · Nebenjob'],
    auto_dialogue: ['random pulse · conversation', 'Zufallsimpuls · Gespräch'],
    auto_district: ['random pulse · district', 'Zufallsimpuls · Bezirk'],
    auto_ending: ['random pulse · ending', 'Zufallsimpuls · Ende'],
  };
  const e = map[String(trigger || '').toLowerCase()];
  return e ? L(e[0], e[1]) : String(trigger || '—').replace(/_/g, ' ');
}
function evoVersionListHtml(status) {
  const hist = (status && Array.isArray(status.lineage) ? status.lineage : (Array.isArray(EVO.history) ? EVO.history : [])).slice();
  const rows = [{ version: 0, name: L('BASE INDEX', 'BASIS INDEX'), summary_en: '', summary_de: '', trigger: 'seed', createdAt: '' }, ...hist];
  rows.sort((a, b) => (b.version || 0) - (a.version || 0));
  return rows.map(h => {
    const v = Number(h.version) || 0, cur = v === EVO.version;
    const sum = v === 0
      ? L('Original seed build before any mutation layers.', 'Ursprünglicher Seed-Build vor allen Mutationsschichten.')
      : evoSummaryLine(h);
    const meta = v === 0
      ? L('seed · base index.html', 'Seed · Basis index.html')
      : [evoTriggerLabel(h.trigger), evoVersionDate(h.createdAt)].filter(Boolean).join(' · ');
    return `<div class="evo-ver${cur ? ' is-current' : ''}" data-ver="${v}">
      <div class="evo-ver-head"><span class="evo-ver-tag">${v === 0 ? 'base' : '_v' + v}</span><strong>${esc(h.name || '?')}</strong>
      ${cur ? `<span class="evo-ver-cur">${L('CURRENT', 'AKTIV')}</span>` : ''}
      ${cur ? `<span class="evo-ver-open is-current">${L('LOADED', 'GELADEN')}</span>` : `<a class="evo-ver-open" data-open-ver="${v}" href="${esc(evoVersionHref(v))}">${L('OPEN ▸', 'ÖFFNEN ▸')}</a>`}</div>
      <div class="evo-ver-sum">${esc(sum)}</div>
      ${meta ? `<div class="evo-ver-meta">${esc(meta)}</div>` : ''}
    </div>`;
  }).join('');
}
function evoAutoLabel() { return EVO.autoOn ? L('AUTO-EVOLVE: ON', 'AUTO-EVOLVE: AN') : L('AUTO-EVOLVE: OFF', 'AUTO-EVOLVE: AUS'); }
function evoAutoStatus() {
  if (!EVO.autoOn) return L('OFF', 'AUS');
  const st = EVO.autoState || {};
  if (st.pending) return L('ON · A QUESTION IS WAITING', 'AN · EINE FRAGE WARTET');
  const wait = Math.ceil(((st.cooldownUntil || 0) - Date.now()) / 1000);
  if (wait > 0) return L('ON · COOLDOWN ' + wait + 's', 'AN · ABKLINGZEIT ' + wait + 's');
  return L('ON · WATCHING YOUR NEXT MOVE', 'AN · BEOBACHTET DEINEN NÄCHSTEN SCHRITT');
}
function openVersionsModal() {
  if (mode !== 'play' || overlay) return;
  const root = evoApiRoot();
  const html = modalShell('evo://lineage', (EVO.version ? evoLineLabel() : L('seed', 'Seed')) + ' → _v' + evoNextVersion(), `<div class="evo-request evo-versions">
    <div class="evo-kicker">${L('CITY LINEAGE', 'STAMMBAUM DER STADT')} // <span id="evo-daemon-state">${root ? L('pinging…', 'pinge…') : 'OFFLINE'}</span></div>
    <h2 class="evo-title">${L('VERSIONS OF VESPER-9', 'VERSIONEN VON VESPER-9')}</h2>
    <p class="evo-lede">${L('Every rewrite is a cumulative layer. Open any existing version with your saved run, or ask the daemon to write the next one.', 'Jeder Umbau ist eine kumulative Schicht. Öffne eine bestehende Version mit deinem gespeicherten Lauf oder lass den Daemon die nächste schreiben.')}</p>
    <div class="evo-ver-list" id="evo-ver-list">${evoVersionListHtml()}</div>
    <div class="evo-sec">${L('AUTO-EVOLVE', 'AUTO-EVOLVE')} <span id="evo-auto-status">${esc(evoAutoStatus())}</span></div>
    <p class="evo-auto-hint">${L('Not scheduled or guaranteed: actions can roll for a question from the city; your answer decides whether it rewrites itself. Toggle, cooldown and pending question persist in localStorage.', 'Nicht geplant und nicht garantiert: Aktionen können bewirken, dass die Stadt eine Frage stellt; deine Antwort entscheidet, ob sie sich neu schreibt. Schalter, Abklingzeit und offene Frage liegen in localStorage.')}</p>
    <div class="choices">
      ${choiceBtn(0, L('REWRITE THE CITY // REQUEST', 'STADT NEU SCHREIBEN // AUFTRAG'), 'primary')}
      <button type="button" class="choice-btn evo-auto-btn" data-evo-auto="1"><span class="num">AUTO</span><span id="evo-auto-label">${evoAutoLabel()}</span><span class="arrow">▸</span></button>
      ${choiceBtn(1, L('CLOSE', 'SCHLIESSEN'))}
    </div>
  </div>`);
  openOverlay({ type:'evo-versions', html, handlers:[
    () => { closeOverlay(); openEvolutionModal(); },
    closeOverlay,
  ], ariaLabel:L('City versions', 'Stadtversionen') });
  el.overlayCard.querySelectorAll('a[data-open-ver]').forEach(a => a.addEventListener('click', () => { try { saveGame(); } catch (e) {} }));
  const autoBtn = el.overlayCard.querySelector('[data-evo-auto]');
  if (autoBtn) autoBtn.addEventListener('click', () => {
    setAutoOn(!EVO.autoOn);
    const lab = document.getElementById('evo-auto-label'); if (lab) lab.textContent = evoAutoLabel();
    const stat = document.getElementById('evo-auto-status'); if (stat) stat.textContent = evoAutoStatus();
  });
  if (root) {
    evoCall({ action:'status' }, 3000).then(st => {
      EVO.status = st; EVO.online = true;
      if (Array.isArray(st.lineage)) EVO.history = st.lineage.slice();
      if (overlay && overlay.type === 'evo-versions') {
        const n = document.getElementById('evo-daemon-state'); if (n) n.textContent = 'ONLINE · _v' + st.version + ' → _v' + st.nextVersion;
        const head = el.overlayCard.querySelector('.mh-right'); if (head) head.textContent = (EVO.version ? evoLineLabel() : 'seed') + ' → _v' + evoNextVersion();
        const listEl = document.getElementById('evo-ver-list'); if (listEl) listEl.innerHTML = evoVersionListHtml(st);
        const autoStat = document.getElementById('evo-auto-status'); if (autoStat) autoStat.textContent = evoAutoStatus();
        el.overlayCard.querySelectorAll('a[data-open-ver]').forEach(a => a.addEventListener('click', () => { try { saveGame(); } catch (e) {} }));
      }
    }).catch(() => {
      EVO.online = false;
      if (overlay && overlay.type === 'evo-versions') { const n = document.getElementById('evo-daemon-state'); if (n) n.textContent = 'OFFLINE'; }
    });
  }
}
function openEvolutionModal(preset = '') {
  if (mode !== 'play' || overlay) return;
  const root = evoApiRoot();
  const autoText = evoAutoLabel;
  const presets = [L('Make it rain neon.', 'Lass Neon regnen.'), L('Give the city a second moon.', 'Gib der Stadt einen zweiten Mond.'), L('Teach the vending machines to sing.', 'Bring den Automaten das Singen bei.')];
  const html = modalShell('evo://request', (EVO.version ? evoLineLabel() : 'seed') + ' → _v' + evoNextVersion(), `<div class="evo-request">
    <div class="evo-kicker">${L('SELF-MODIFICATION DAEMON', 'SELBSTMODIFIKATIONS-DAEMON')} // <span id="evo-daemon-state">${root ? L('pinging…', 'pinge…') : 'OFFLINE'}</span></div>
    <h2 class="evo-title">${L('REWRITE THE CITY', 'SCHREIB DIE STADT NEU')}</h2>
    <p class="evo-lede">${L('Send a mutation request. The daemon adds your prompt and save state to a model call, writes the next self-contained build to <code>_vN/index.html</code>, then drops you into it with your progress intact.',
                          'Sende einen Mutationsauftrag. Der Daemon gibt deinen Prompt und Spielstand an ein Modell weiter, schreibt den nächsten eigenständigen Build nach <code>_vN/index.html</code> und setzt dich mit deinem Fortschritt dort ab.')}</p>
    <div class="evo-sec">${L('LINEAGE', 'AHNENREIHE')} <span>${esc(EVO.version ? evoLineLabel() : L('seed build', 'Seed-Build'))}</span></div>
    <div class="evo-hist" id="evo-hist">${evoHistoryHtml()}</div>
    <label class="evo-label" for="evo-directive">${L('MUTATION DIRECTIVE (OPTIONAL)', 'MUTATIONSBEFEHL (OPTIONAL)')}</label>
    <textarea id="evo-directive" maxlength="400" rows="2" placeholder="${L('e.g. make it rain neon; teach the city to sing…', 'z. B. lass Neon regnen; bring der Stadt das Singen bei…')}">${esc(preset || '')}</textarea>
    <div class="evo-presets">${presets.map(p => `<button type="button" class="evo-preset" data-evo-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="evo-preview"><span>${L('PROMPT PREVIEW', 'PROMPT-VORSCHAU')}</span><code id="evo-prompt-preview"></code></div>
    <div class="evo-daemon-note" id="evo-daemon-note">${root ? '' : L('No daemon reachable: open this game through <code>node server.mjs</code> to enable rewriting.', 'Kein Daemon erreichbar: Öffne das Spiel über <code>node server.mjs</code>, um das Umschreiben zu aktivieren.')}</div>
    <div class="choices">
      ${choiceBtn(0, L('TRANSMIT // REDEFINE CITY', 'SENDEN // STADT NEU DEFINIEREN'), 'primary')}
      <button type="button" class="choice-btn evo-auto-btn" data-evo-auto="1"><span class="num">AUTO</span><span id="evo-auto-label">${autoText()}</span><span class="arrow">▸</span></button>
      ${choiceBtn(1, L('CLOSE', 'SCHLIESSEN'))}
    </div>
  </div>`);
  openOverlay({ type:'evo-request', html, handlers:[
    () => { const ta = document.getElementById('evo-directive'); startEvolution('manual', { auto:false, directive: ta ? ta.value : '' }); },
    closeOverlay,
  ], ariaLabel:L('Self-modification request', 'Selbstmodifikations-Auftrag') });
  const ta = document.getElementById('evo-directive');
  if (ta) ta.addEventListener('input', updateEvoPreview);
  el.overlayCard.querySelectorAll('[data-evo-preset]').forEach(b => b.addEventListener('click', () => { if (ta) { ta.value = b.dataset.evoPreset; ta.focus(); updateEvoPreview(); } }));
  const autoBtn = el.overlayCard.querySelector('[data-evo-auto]');
  if (autoBtn) autoBtn.addEventListener('click', () => {
    setAutoOn(!EVO.autoOn);
    const lab = document.getElementById('evo-auto-label'); if (lab) lab.textContent = evoAutoLabel();
  });
  updateEvoPreview();
  if (root) {
    evoCall({ action:'status' }, 3000).then(st => {
      EVO.status = st; EVO.online = true;
      if (Array.isArray(st.lineage)) EVO.history = st.lineage.slice();
      if (overlay && overlay.type === 'evo-request') {
        const n = document.getElementById('evo-daemon-state'); if (n) n.textContent = 'ONLINE · _v' + st.version + ' → _v' + st.nextVersion;
        const head = el.overlayCard.querySelector('.mh-right');
        if (head) head.textContent = (EVO.version ? evoLineLabel() : 'seed') + ' → _v' + evoNextVersion();
        const histEl = document.getElementById('evo-hist'); if (histEl) histEl.innerHTML = evoHistoryHtml();
        updateEvoPreview();
      }
      const note = document.getElementById('evo-daemon-note');
      if (note) note.innerHTML = `${L('Model', 'Modell')}: <code>${esc(st.model || 'opencode-go/deepseek-v4.1-flash')}</code> · ${L('a request can take several minutes (up to 15); keep this tab open.', 'ein Auftrag kann mehrere Minuten dauern (bis zu 15); lass den Tab offen.')}`;
    }).catch(err => {
      EVO.online = false;
      const n = document.getElementById('evo-daemon-state'); if (n) n.textContent = 'OFFLINE';
      const note = document.getElementById('evo-daemon-note');
      if (note) note.innerHTML = L('Daemon unreachable. Start this folder with <code>node server.mjs</code> to let the city rewrite itself.', 'Daemon nicht erreichbar. Starte diesen Ordner mit <code>node server.mjs</code>, damit die Stadt sich selbst umschreiben kann.');
    });
  }
}

/* Public mutation API used by generated layers */
const EVO_PUBLIC_API = {
  get state() { return S; },
  get lang() { return LANG; },
  get version() { return EVO.version; },
  get district() { const d = districtAt(S.player.x, S.player.y); return d ? d.id : null; },
  get relays() { return activeRelayCount(); },
  get echoes() { return echoCount(); },
  get root() { return document.documentElement; },
  get viewport() { return el.viewport; },
  get grid() { return el.grid; },
  get logEl() { return el.log; },
  addStyle(id, css) { let s = document.getElementById(id); if (!s) { s = document.createElement('style'); s.id = id; s.dataset.evoAdded = '1'; document.head.appendChild(s); } s.textContent = String(css || ''); return s; },
  removeStyle(id) { const s = document.getElementById(id); if (s) s.remove(); },
  addOverlay(id, html) { let n = document.getElementById(id); if (!n) { n = document.createElement('div'); n.id = id; n.dataset.evoAdded = '1'; document.body.appendChild(n); } n.innerHTML = String(html || ''); return n; },
  removeOverlay(id) { const n = document.getElementById(id); if (n) n.remove(); },
};
window.HALF_LIGHT_EVO = {
  on: evoOn, once: evoOnce, pick: (en, de) => T(en, de),
  log: (html, tag = 'EVO', cls = '') => addLog(tag, String(html), cls),
  toast: (html, kind = '', ms = 2500) => showToast(String(html), kind, ms),
  get version() { return EVO.version; }, get manifest() { return EVO.manifest; }, get lang() { return LANG; },
  get state() { return S; },
  get api() { return EVO_PUBLIC_API; },
};

/* =========================================================================
   20 · SAVE / TITLE / BOOT / MAIN LOOP
   ========================================================================= */
function refreshTitle() {
  const sv = loadSave();
  if (!sv) {
    el.btnResume.hidden = true;
    el.btnStart.className = 'btn-big primary';
    el.btnStart.innerHTML = `<span>[ ENTER ]</span> ${T('JACK IN', 'EINKLINKEN')}`;
    return;
  }
  el.btnResume.hidden = false;
  el.btnResume.className = 'btn-big primary';
  el.btnStart.className = 'btn-big';
  el.btnStart.innerHTML = `<span>[ N ]</span> ${T('NEW RUN', 'NEUER LAUF')}`;
  const d = districtAt(sv.player.x, sv.player.y);
  const dn = d ? dName(d) : 'VESPER-9';
  const ec = Object.keys(sv.echoes || {}).length;
  el.btnResume.dataset.resume = '1';
  el.btnResume.innerHTML = sv.flags && sv.flags.ended
    ? `<span>[ ENTER ]</span> ${T('RESUME · FREE ROAM', 'FORTSETZEN · FREIES SPIEL')}`
    : `<span>[ ENTER ]</span> ${T('RESUME', 'FORTSETZEN')} · ${esc(dn)} · ${ec}/10 ${T('TAPES', 'BÄNDER')}`;
}
function applyStaticLanguage() {
  document.documentElement.lang = LANG;
  document.title = T('HALF//LIGHT — a terminal-scale open world', 'HALF//LIGHT — eine Open World im Terminalformat');
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute('content', T(
    'HALF//LIGHT — a terminal-scale cyberpunk open world for the browser. Run Vesper-9, jack its relays, warp between jacks, and find out who turned off the lights.',
    'HALF//LIGHT — eine Cyberpunk-Open-World im Terminalformat für den Browser. Lauf durch Vesper-9, zapf die Relais an, warpe zwischen Jacks und finde heraus, wer das Licht ausgeknipst hat.'));
  document.querySelectorAll('[data-en]').forEach(n => { n.textContent = LANG === 'de' && n.dataset.de ? n.dataset.de : n.dataset.en; });
  document.querySelectorAll('[data-html-en]').forEach(n => { n.innerHTML = LANG === 'de' && n.dataset.htmlDe ? n.dataset.htmlDe : n.dataset.htmlEn; });
  if (el.btnLang) {
    el.btnLang.innerHTML = '<b>' + (LANG === 'de' ? 'EN' : 'DE') + '</b>';
    el.btnLang.title = LANG === 'de' ? 'Switch to English' : 'Auf Deutsch umschalten';
    el.btnLang.setAttribute('aria-label', LANG === 'de' ? 'Switch to English' : 'Auf Deutsch umschalten');
  }
  if (el.btnEvolve) {
    el.btnEvolve.innerHTML = EVO.version ? 'EVO <b>v' + EVO.version + '</b>' : 'EVO';
    el.btnEvolve.title = T('Versions & self-modification (V)', 'Versionen & Selbstmodifikation (V)');
  }
  if (el.btnMap) { el.btnMap.title = T('City map (M)', 'Stadtkarte (M)'); el.btnMap.textContent = T('MAP', 'KARTE'); }
  if (el.btnHelp) el.btnHelp.title = T('Field manual (H)', 'Handbuch (H)');
  if (el.btnSound) el.btnSound.title = T('Toggle sound', 'Ton umschalten');
  if (el.btnHowto) el.btnHowto.innerHTML = LANG === 'de' ? '<span>[ H ]</span> HANDBUCH' : '<span>[ H ]</span> FIELD MANUAL';
  if (el.titleLang) {
    el.titleLang.innerHTML = LANG === 'de' ? '<span>[ EN ]</span> ENGLISH' : '<span>[ DE ]</span> DEUTSCH';
    el.titleLang.title = LANG === 'de' ? 'Switch to English' : 'Auf Deutsch umschalten';
  }
  const tv = document.getElementById('title-version');
  if (tv) tv.textContent = EVO.version > 0 ? '· MUTATION _v' + EVO.version : '';
  if (el.cmd) {
    el.cmd.placeholder = window.innerWidth <= 700
      ? T("type a command · 'help'", "Befehl · 'help'")
      : T("press / to type · 'help' lists commands", "Drück / zum Tippen · 'help' zeigt Befehle");
    if (document.activeElement !== el.cmd) el.cmdHint.textContent = T('STDOUT', 'AUSGABE');
  }
  Sound.updateButton();
  refreshSignalCard();
  evoEmit('langchange', { lang: LANG });
}
function setLang(lang) {
  const next = lang === 'de' ? 'de' : 'en';
  if (next === LANG) return;
  LANG = next; saveLang();
  applyStaticLanguage();
  if (mode === 'title') refreshTitle();
  else if (overlay) {
    const typ = overlay.type;
    if (typ === 'manual') { closeOverlay(); openManual(); }
    else if (typ === 'map') { closeOverlay(); openMap(); }
    else if (typ === 'warp') { closeOverlay(); showWarp(); }
    else if (overlay.closable !== false) closeOverlay();
  }
  renderLog(); renderToast(); syncHud(); renderMaps(); updatePrompt();
  el.app.dataset.lang = LANG;
}
function announceEvolutionArrival() {
  const m = EVO.manifest || {};
  const name = m.name || ('MUTATION _v' + EVO.version);
  const sumEn = m.summary ? (m.summary.en || m.summary.de || '') : '';
  const sumDe = m.summary ? (m.summary.de || m.summary.en || '') : '';
  addLogL('EVO', `Mutation <strong>_v${EVO.version}</strong> live — <strong>${esc(name)}</strong>${sumEn ? ': ' + esc(sumEn) : ''}`,
                 `Mutation <strong>_v${EVO.version}</strong> live — <strong>${esc(name)}</strong>${sumDe ? ': ' + esc(sumDe) : ''}`);
  showToastL(`_v${EVO.version} // ${esc(name)}`, `_v${EVO.version} // ${esc(name)}`, 'good', 4200);
}
function resetRuntime() {
  logs = []; renderLog(); trails = [];
  heldDirs.clear(); dirOrder = []; shiftHeld = false; exhausted = false;
  stepTimer = 0; blinkCD = 0; pulseCD = 0; saveDirty = false; overlay = null; pulse = null;
  seenDistricts = new Set(); lastRuntimeDistrict = null; talkCounts = {};
  el.overlay.hidden = true; el.overlayCard.innerHTML = ''; el.overlayCard.className = 'modal';
  el.vpToast.className = 'vp-toast'; el.vpGlitch.className = 'vp-glitch'; el.vpPulse.className = 'vp-pulse';
  el.vpDistrict.classList.remove('show');
  el.cmd.value = ''; cmdHistory.length = 0; histIdx = 0;
  lastTs = performance.now();
}
function clearAllLocalData() {
  try { localStorage.clear(); } catch (e) {}
  try { sessionStorage.clear(); } catch (e) {}
}
function debugNewRun() {
  clearAllLocalData();
  cancelPendingEvolution();
  LANG = 'en';
  applyStaticLanguage();
  Sound.muted = false; Sound.updateButton();
  EVO.autoOn = true;
  EVO.autoState = defaultAutoState();
  EVO.autoRng = Math.random;
  EVO.offlineNoticed = false;
  startGame(false);
  addLogL('SYS', 'All local data wiped. Fresh run started.', 'Alle lokalen Daten gelöscht. Neuer Lauf gestartet.');
}
function startGame(resume) {
  if (overlay) { overlay = null; el.overlay.hidden = true; el.overlayCard.innerHTML = ''; }
  let loaded = null;
  if (resume) loaded = loadSave();
  S = loaded ? loaded : freshState();
  if (!resume) { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  syncRosenWorldFlags();
  setFacing(S.player.dir);
  mode = 'play';
  el.app.dataset.mode = 'play'; el.app.dataset.ending = S.flags.ended || '';
  el.app.dataset.lang = LANG;
  el.title.classList.add('is-hidden'); el.title.setAttribute('aria-hidden', 'true');
  resetRuntime();
  resetSignalArt();
  Sound.init();
  if (Sound.ctx) Sound.resume();
  Sound.setMood((districtAt(S.player.x, S.player.y) || { id:'capsule' }).id);
  Sound.updateButton();
  if (resume) {
    addLogL('SYS', 'Uplink restored. Welcome back, rook.', 'Uplink wiederhergestellt. Willkommen zurück, Rook.');
    const lj = NODE[S.lastNode] || NODE.home;
    addLogL('NET', `Last jack: <strong>${esc(txL(lj.name, 'en'))}</strong>. Grid at ${staticLevel()}% static.`,
                   `Letzter Jack: <strong>${esc(txL(lj.name, 'de'))}</strong>. Netz bei ${staticLevel()} % Rauschen.`);
  } else {
    addLogL('SYS', 'halflight os 0.9.3 — public-access terminal. Unlicensed build.',
                   'halflight os 0.9.3 — öffentliches Terminal. Build ohne Lizenz.');
    addLogL('MSG', 'ROOK: the laundromat relay flatlined at 03:07. boot it before the whole row goes dark. — M',
                   'ROOK: Das Waschsalon-Relais ist um 03:07 ausgefallen. Fahr es hoch, bevor die ganze Zeile dunkel wird. — M');
    addLogL('TIP', 'Hold WASD to run · SHIFT to sprint · E to jack in. Press T any time to open the warp net.',
                   'WASD halten zum Laufen · SHIFT sprinten · E zum Einklinken. Drück jederzeit T für das Warp-Netz.');
  }
  // make sure the runtime tracker matches the loaded location
  fitViewport();
  afterStep();
  saveGame();
  el.viewport.focus({ preventScroll:true });
  lastTs = performance.now();
  evoEmit('start', { resume, version: EVO.version });
  if (EVO.autoState && EVO.autoState.pending) scheduleAutoQuestion(1100);
}
function toggleSound() {
  if (!Sound.ctx) Sound.init();
  const m = Sound.toggle();
  if (m) { addLogL('SYS', 'Audio muted.', 'Ton aus.'); } else { addLogL('SYS', 'Audio online.', 'Ton an.'); }
}

function loop(ts) {
  const dt = Math.min(.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (mode === 'play') {
    if (!overlay) {
      S.elapsed += dt;
      if (blinkCD > 0) blinkCD = Math.max(0, blinkCD - dt);
      if (pulseCD > 0) pulseCD = Math.max(0, pulseCD - dt);
      const dir = currentDir();
      const typing = document.activeElement === el.cmd;
      if (dir && !typing) {
        stepTimer -= dt;
        let guard = 0;
        while (stepTimer <= 0 && guard < 3 && !overlay) {
          guard++;
          const wantSprint = shiftHeld && !exhausted && S.stamina > .02;
          const dur = wantSprint ? .062 : .098;
          const moved = tryMove(dir, wantSprint);
          stepTimer += dur;
          if (!moved) { stepTimer = Math.min(stepTimer, .07); break; }
        }
        if (stepTimer < -.05) stepTimer = 0;
      } else {
        stepTimer = Math.min(stepTimer, 0);
      }
      const moving = !!dir && !typing && !overlay;
      const sprinting = moving && shiftHeld && !exhausted && S.stamina > .02;
      if (sprinting) {
        S.stamina = Math.max(0, S.stamina - dt * .24);
        if (S.stamina <= 0) { exhausted = true; showToastL('OVERCLOCK DEPLETED // RECHARGING', 'OVERCLOCK LEER // LÄDT AUF', 'warn', 1500); }
      } else {
        S.stamina = Math.min(1, S.stamina + dt * .15);
        if (exhausted && S.stamina >= .3) exhausted = false;
      }
      // hazard bleed / slow self-repair
      const pi = ID(S.player.x, S.player.y);
      if (HAZ[pi]) {
        S.integrity -= 17 * dt;
        if (S.integrity <= 0) { syncHud(); blackout(); }
        else {
          // warnings every ~1.6s
          if (!loop._warnT) loop._warnT = 0; loop._warnT += dt;
          if (loop._warnT > 1.6) { loop._warnT = 0; addLogL('WARN', 'STATIC BLEED — integrity falling. Keep moving or blink out.', 'RAUSCHEN — Integrität sinkt. Beweg dich oder blink hinaus.'); Sound.error(); triggerGlitch(160); showToastL('STATIC BLEED // KEEP MOVING', 'RAUSCHEN // WEITERBEWEGEN', 'warn', 1400); }
        }
      } else {
        loop._warnT = 0;
        if (S.integrity < S.maxIntegrity) S.integrity = Math.min(S.maxIntegrity, S.integrity + dt * .35);
      }
      if (fadeTrails(dt)) renderWorld();
      saveTick += dt; if (saveTick > 2.5) { saveTick = 0; if (saveDirty) saveGame(); }
      hudTick += dt; if (hudTick > .1) { hudTick = 0; syncHud(); }
      waveTick += dt; if (waveTick > .24) { waveTick = 0; idleTicker += .24; renderWave(); }
      clockTick += dt;
    } else {
      if (overlay.type === 'pulse') updatePulse(dt);
      if (fadeTrails(dt)) renderWorld();
    }
  } else if (mode === 'title') {
    idleTicker += dt;
    waveTick += dt; if (waveTick > .3) { waveTick = 0; renderWave(); }
  }
  requestAnimationFrame(loop);
}

/* =========================================================================
   21 · DEBUG HOOKS + INITIALISATION
   ========================================================================= */
window.__HL = {
  get S() { return S; }, get mode() { return mode; }, get overlay() { return overlay; }, get view() { return view; }, get pulse() { return pulse; }, get evo() { return EVO; }, get lang() { return LANG; }, get signal() { return SIGNAL; },
  setLang, openEvolutionModal, openVersionsModal, buildMutationPrompt, announceEvolutionArrival, debugNewRun, clearAllLocalData,
  W, H, SOL, HAZ, KIND, CH, CL, ID, DISTRICTS, NODES, RELAYS, ECHOES, NPCS, VENDING, TOWER, ENDINGS, PORTRAITS,
  activeRelayCount, echoCount, getObjective, findInteractable, isLockedEntity, entityAt,
  isWalkable(x, y) { return inb(x, y) && !SOL[ID(x, y)] && !isLockedEntity(x, y); },
  debugTeleport(x, y, dir = 'down') {
    if (!inb(x, y) || SOL[ID(x, y)]) return false;
    trails = []; S.player.x = x; S.player.y = y; setFacing(dir); afterStep(); renderWorld(); saveGame(); return true;
  },
  debugSolvePulse(kind = 'perfect') {
    if (!pulse || overlay?.type !== 'pulse') return false;
    pulse.pos = kind === 'normal' ? pulse.zoneStart + pulse.zoneW * .15 : pulse.zoneStart + pulse.zoneW * .5;
    lockPulse(); return true;
  },
  debugLockPulse() { lockPulse(); },
  debugActivateRelay(id) { const r = RELAY[id]; if (r) { if (overlay) closeOverlay(); activateRelay(r); return true; } return false; },
  debugCollectEcho(id) { const ec = ECHOES.find(x => x.id === id); if (!ec) return false; if (overlay) closeOverlay(); S.player.x = ec.x; S.player.y = ec.y; collectEchoAt(ec.x, ec.y); return true; },
  debugOpenRelay(id) { const r = RELAY[id]; if (r) { if (overlay) closeOverlay(); openPulse(r); return true; } return false; },
  debugTower() { if (overlay) closeOverlay(); interactTower(); },
  debugTalk(id) { if (overlay) closeOverlay(); talkTo(id); },
  debugTriggerEnding(kind) { if (overlay) closeOverlay(); S.flags.ended = null; S.relays.capsule = S.relays.bazaar = S.relays.spire = S.relays.gardens = S.relays.docks = true; triggerEnding(kind); },
  renderMaps, fitViewport, startGame, goTitle,
};

function init() {
  generateWorld();
  S = freshState(); setFacing('down');
  Sound.muted = (() => { try { return localStorage.getItem('hl.muted') === '1'; } catch (e) { return false; } })();
  applyStaticLanguage();
  placeStatusBar();
  Sound.updateButton();
  initMaps();
  refreshTitle();
  fitViewport();
  renderWave();
  renderMaps();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitViewport(); renderMaps(); }).catch(() => {});
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { placeStatusBar(); fitViewport(); renderMaps(); }, 80); });
  window.addEventListener('orientationchange', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { placeStatusBar(); fitViewport(); }, 180); });
  const onDockChange = () => { placeStatusBar(); fitViewport(); renderMaps(); };
  if (SIGNAL_DOCK_MQ.addEventListener) SIGNAL_DOCK_MQ.addEventListener('change', onDockChange);
  else if (SIGNAL_DOCK_MQ.addListener) SIGNAL_DOCK_MQ.addListener(onDockChange);
  const params = new URLSearchParams(location.search);
  if (params.get('evo') === '1' && loadSave()) {
    startGame(true);
    if (EVO.version > 0) announceEvolutionArrival();
  }
  setTimeout(() => evoEmit('ready', { version: EVO.version, lang: LANG }), 0);
  requestAnimationFrame(loop);
}
init();

})();

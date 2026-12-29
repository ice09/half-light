// Local Playwright shim for the test scripts.
// Uses a normal `playwright` install when present; otherwise falls back to the
// toolbox copy + cached Chromium on this machine. Set CHROME_PATH to override.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); }
catch (e) { pw = require('/home/hal9000/projects/ai-toolbox/node_modules/playwright'); }

const candidates = [
  process.env.CHROME_PATH,
  '/home/hal9000/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
].filter(Boolean);
const executablePath = candidates.find(p => existsSync(p));

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const url = pathToFileURL(join(ROOT, 'index.html')).href;
export function shot(name) {
  const dir = join(ROOT, 'test', 'artifacts');
  mkdirSync(dir, { recursive: true });
  return join(dir, name);
}
export function launch(extra = {}) {
  return pw.chromium.launch({ ...(executablePath ? { executablePath } : {}), ...extra });
}

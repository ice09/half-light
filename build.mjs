/* Bundles src/shell.html + src/style.css + src/game.js + fonts into a single self-contained index.html. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
let style = read('src/style.css');
let game = read('src/game.js');
const shell = read('src/shell.html');

// inline fonts referenced as url(fonts/....woff2)
style = style.replace(/url\(fonts\/([^)]+\.woff2)\)/g, (_, file) => {
  const data = readFileSync(join(root, 'fonts', file)).toString('base64');
  return `url(data:font/woff2;base64,${data})`;
});

// Use a replacer function so `$` sequences in game code are not treated specially.
const out = shell
  .replace('/*__STYLE__*/', () => style)
  .replace('/*__GAME__*/', () => game);
writeFileSync(join(root, 'index.html'), out);
console.log('built index.html', (out.length / 1024).toFixed(1) + ' KB');

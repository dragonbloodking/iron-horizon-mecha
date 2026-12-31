import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');
const items = ['index.html', 'style.css', 'manifest.json', 'sw.js', 'src', 'icons'];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const item of items) {
  const src = path.join(root, item);
  const dst = path.join(outDir, item);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, dst, { recursive: true });
}

console.log('Synced web assets into www/');

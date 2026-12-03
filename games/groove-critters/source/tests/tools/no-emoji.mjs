// Fails if any emoji (or decorative pictograph) appears in code, UI or docs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const roots = ['src', 'tests', 'index.html', 'README.md', 'PLANNING.md', 'dist'];
const re = /[\p{Extended_Pictographic}☀-➿⬀-⯿️]/u;
const hits = [];
const walk = (p) => {
  let st; try { st = statSync(p); } catch { return; }
  if (st.isDirectory()) { if (!p.endsWith('out')) for (const f of readdirSync(p)) walk(join(p, f)); return; }
  if (!/\.(ts|js|mjs|css|html|md|json)$/.test(p) || p.endsWith('no-emoji.mjs')) return;
  readFileSync(p, 'utf8').split('\n').forEach((l, i) => { const m = l.match(re); if (m) hits.push(`${p}:${i + 1}: ${m[0]}`); });
};
roots.forEach(walk);
console.log(hits.length ? hits.join('\n') : 'no emoji found');
process.exit(hits.length ? 1 : 0);

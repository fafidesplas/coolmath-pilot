// HOP RACE - lists every mp3 in assets/sfx/ and assets/music/ in build.json "data", so the release build
// copies them next to index.html. `npm run build` runs it first; other data entries are kept as they are.
// The build flattens data files into one folder, so two files with the same name in different folders stop it.

import fs from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = join(gameDir, 'build.json');
const dirs = ['assets/sfx', 'assets/music'];

const audio = [];
for (const dir of dirs)
{
    const abs = join(gameDir, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs, { recursive: true }).sort())
        if (/\.mp3$/i.test(f)) audio.push(`${dir}/${f.split('\\').join('/')}`);
}

const seen = new Map();
for (const f of audio)
{
    const b = basename(f).toLowerCase();
    if (seen.has(b)) throw new Error(`Two audio files share the name ${basename(f)}: ${seen.get(b)} and ${f}. Rename one.`);
    seen.set(b, f);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const other = (config.data ?? []).filter(f => !dirs.some(d => f.startsWith(d + '/')));
const data = [...other, ...audio];
if (JSON.stringify(data) != JSON.stringify(config.data ?? []))
{
    config.data = data;
    fs.writeFileSync(configPath, JSON.stringify(config, null, 4) + '\n');
}
console.log(`Audio: ${audio.length} mp3 file${audio.length == 1 ? '' : 's'} in build.json data`);

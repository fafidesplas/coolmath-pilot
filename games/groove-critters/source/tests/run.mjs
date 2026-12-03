// Test runner: node tests/run.mjs [offline] [live] [e2e]
// - offline/live run against the Vite dev server (TypeScript modules imported in the page)
// - e2e runs against the production build (npm run build first)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';
import { offlineSuite } from './offline.mjs';
import { liveSuite } from './live.mjs';
import { e2eSuite } from './e2e.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'tests', 'out');
mkdirSync(outDir, { recursive: true });
const want = process.argv.slice(2);
const run = (s) => want.length === 0 || want.includes(s);

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
const save = (name, data) => writeFileSync(join(outDir, name), data);
const report = {};

const ARGS = ['--autoplay-policy=no-user-gesture-required'];

if (run('offline') || run('live')) {
  const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: true } });
  await server.listen();
  const browser = await chromium.launch({ args: ARGS });
  try {
    if (run('offline')) {
      const page = await browser.newPage();
      page.on('pageerror', (e) => check('offline page: no uncaught errors', false, e.message));
      await page.goto('http://localhost:5199/coolmath-music-maker/?test');
      report.offline = await offlineSuite(page, check, save);
      await page.close();
    }
    if (run('live')) {
      report.live = await liveSuite(browser, 'http://localhost:5199/coolmath-music-maker/?test', check);
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

if (run('e2e')) {
  const server = await preview({ root, logLevel: 'error', preview: { port: 5198, strictPort: true } });
  try {
    report.e2e = await e2eSuite('http://localhost:5198/coolmath-music-maker/', check, save);
  } finally {
    await new Promise((r) => server.httpServer.close(r));
  }
}

save('report.json', JSON.stringify({ date: new Date().toISOString(), results, report }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

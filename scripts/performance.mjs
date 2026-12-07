import { spawnSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromiumPath } from './chromium.mjs';

const chrome = chromiumPath();
if (!chrome) throw new Error('Install Playwright Chromium or set BOOKEY_CHROMIUM_PATH.');
const require = createRequire(import.meta.url);
const result = spawnSync(process.execPath, [require.resolve('@lhci/cli/src/cli.js'), 'collect', '--config=lighthouserc.cjs'], {
  stdio: 'inherit', env: { ...process.env, CHROME_PATH: chrome },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

// LHCI clears previous results on collect. Read only the three landing measurements.
const files = (await readdir('.lighthouseci')).filter(name => /^lhr-.*\.json$/.test(name));
if (files.length !== 3) throw new Error('Expected three fresh Lighthouse runs.');
const samples = [];
for (const file of files) {
  const report = JSON.parse(await readFile('.lighthouseci/' + file, 'utf8'));
  if (report.runtimeError || report.finalDisplayedUrl !== 'http://127.0.0.1:3102/') throw new Error('Invalid landing measurement in ' + file);
  const sample = {
    performance: report.categories.performance.score,
    lcpMs: report.audits['largest-contentful-paint'].numericValue,
    cls: report.audits['cumulative-layout-shift'].numericValue,
  };
  if (!Object.values(sample).every(Number.isFinite)) throw new Error('Incomplete metrics in ' + file);
  samples.push(sample);
}
const median = key => samples.map(row => row[key]).sort((a, b) => a - b)[1];
const medians = { performance: median('performance'), lcpMs: median('lcpMs'), cls: median('cls') };
console.table(samples);
console.log('Mobile medians', medians);
await writeFile('.lighthouseci/bookey-medians.json', JSON.stringify({ samples, medians }, null, 2) + '\n');
const passed = medians.performance >= 0.85 && medians.lcpMs < 2500 && medians.cls < 0.1;
if (process.env.GITHUB_ACTIONS === 'true') {
  const metrics = `Performance ${Math.round(medians.performance * 100)}/100, LCP ${medians.lcpMs.toFixed(1)} ms, CLS ${medians.cls.toFixed(5)} (three-run medians)`;
  console.log(`::${passed ? 'notice' : 'error'} file=lighthouserc.cjs,title=Bookey mobile performance::${metrics}`);
}
if (!passed) process.exitCode = 1;

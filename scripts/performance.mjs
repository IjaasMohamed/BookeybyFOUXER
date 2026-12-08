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

const urls = require('../lighthouserc.cjs').ci.collect.url;
const measurements = new Map(urls.map(url => [url, []]));
const files = (await readdir('.lighthouseci')).filter(name => /^lhr-.*\.json$/.test(name));
for (const file of files) {
  const report = JSON.parse(await readFile('.lighthouseci/' + file, 'utf8'));
  const samples = measurements.get(report.finalDisplayedUrl);
  if (report.runtimeError || !samples) throw new Error('Unexpected Lighthouse navigation in ' + file);
  const sample = {
    performance: report.categories.performance.score,
    lcpMs: report.audits['largest-contentful-paint'].numericValue,
    cls: report.audits['cumulative-layout-shift'].numericValue,
  };
  if (!Object.values(sample).every(Number.isFinite)) throw new Error('Incomplete metrics in ' + file);
  samples.push(sample);
}

const reports = [];
for (const [url, samples] of measurements) {
  if (samples.length !== 3) throw new Error('Expected three fresh measurements for ' + url);
  const median = key => samples.map(row => row[key]).sort((a, b) => a - b)[1];
  const medians = { performance: median('performance'), lcpMs: median('lcpMs'), cls: median('cls') };
  reports.push({url, samples, medians});
  console.log(url, 'mobile medians', medians);
  const passed = medians.performance >= 0.85 && medians.lcpMs < 2500 && medians.cls < 0.1;
  if (!passed) process.exitCode = 1;
}
await writeFile('.lighthouseci/bookey-medians.json', JSON.stringify(reports, null, 2) + '\n');

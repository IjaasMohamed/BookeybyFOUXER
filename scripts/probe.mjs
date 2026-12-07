import { chromium } from '@playwright/test';
import pg from 'pg';
import { chromiumPath } from './chromium.mjs';
import { withLocalPostgres } from './local-postgres.mjs';

const target = process.argv[2];
if (target === 'browser') {
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  try {
    const page = await browser.newPage();
    await page.setContent('<title>Bookey browser check</title>');
    if (await page.title() !== 'Bookey browser check') throw new Error('Browser page probe failed.');
    console.log('Playwright launched Chromium', browser.version());
  } finally {
    await browser.close();
  }
} else if (target === 'db') {
  await withLocalPostgres(async config => {
    const client = new pg.Client(config);
    await client.connect();
    try {
      const { rows } = await client.query('SHOW server_version');
      console.log('PostgreSQL', rows[0].server_version);
    } finally {
      await client.end();
    }
  });
} else {
  throw new Error('Choose browser or db.');
}

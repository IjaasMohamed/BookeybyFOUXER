import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

export function chromiumPath() {
  const override = process.env.BOOKEY_CHROMIUM_PATH;
  if (override && !existsSync(override)) throw new Error('BOOKEY_CHROMIUM_PATH does not exist.');
  return override || [chromium.executablePath(), '/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
}

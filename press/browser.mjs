// SPDX-License-Identifier: MIT
// Finds a browser: the one Playwright brought, or the Chrome that is already on the machine.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const need = createRequire(import.meta.url);
export async function browser() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      const { chromium } = need(name), own = chromium.executablePath();
      if (own && fs.existsSync(own)) return { chromium, options: {} };
      const chrome = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find((f) => fs.existsSync(f));
      if (chrome) return { chromium, options: { executablePath: chrome, args: ['--no-sandbox'] } };
    } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new Error('No browser. Run: npm install');
}

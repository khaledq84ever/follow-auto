import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const src = path.resolve(import.meta.dirname, '../extension');
const html = fs.readFileSync(path.join(import.meta.dirname, 'fake-x.html'), 'utf8');

/**
 * Opens Chromium with the extension. x.com is always the local fake page and
 * every other address is blocked, so no real account can be touched.
 * fast: use a copy with short waits. Only config.js numbers change.
 */
export async function open({ fast = true, settings, storage } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'follow-auto-'));
  let ext = src;
  if (fast) {
    ext = path.join(tmp, 'ext');
    fs.cpSync(src, ext, { recursive: true });
    const file = path.join(ext, 'config.js');
    let code = fs.readFileSync(file, 'utf8');
    for (const [from, to] of [['min: 15,', 'min: 1,'], ['confirmMs: 6000', 'confirmMs: 1200'],
      ['settleMs: 2500', 'settleMs: 800'], ['scrollMs: 2000', 'scrollMs: 300']]) {
      if (!code.includes(from)) throw new Error(`config.js no longer has "${from}"`);
      code = code.replace(from, to);
    }
    fs.writeFileSync(file, code);
  }
  const profile = path.join(tmp, 'profile');
  const launch = async () => {
    const c = await chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    await c.route(/^https?:/, (r) => {
      const host = new URL(r.request().url()).hostname;
      return ['x.com', 'twitter.com'].includes(host) && r.request().resourceType() === 'document'
        ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort();
    });
    return c;
  };
  let context = await launch();
  // Chromium derives the id of an unpacked extension from its folder path.
  const id = createHash('sha256').update(ext).digest('hex').slice(0, 32)
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));

  const app = {
    get context() { return context; },
    async popup() {
      const p = await context.newPage();
      await p.goto(`chrome-extension://${id}/popup.html`);
      await p.locator('#used').filter({ hasText: /\d/ }).waitFor();
      return p;
    },
    async list(query = '', url = 'https://x.com/someone/followers') {
      const p = await context.newPage();
      await p.goto(`${url}?${query}`);
      return p;
    },
    async storage(set) {
      const p = await app.popup();
      const all = await p.evaluate(async (v) => {
        if (v) await chrome.storage.local.set(v);
        return chrome.storage.local.get();
      }, set);
      await p.close();
      return all;
    },
    async restart() { await context.close(); context = await launch(); },
    async close() { await context.close(); fs.rmSync(tmp, { recursive: true, force: true }); },
  };
  await app.storage({ settings: { delaySec: 1, ...settings }, ...storage });
  return app;
}

export const button = (p) => p.locator('#follow-auto-panel button.main');
export const unfollow = (p) => p.locator('#follow-auto-panel button.unfollow');
export const value = (p, k) => p.locator(`#follow-auto-panel [data-v=${k}]`).textContent();
export const status = (p, text, timeout = 25000) =>
  p.locator('#follow-auto-panel .status').filter({ hasText: text }).waitFor({ timeout });
export const clicks = (p) => p.evaluate(() => window.clicks);

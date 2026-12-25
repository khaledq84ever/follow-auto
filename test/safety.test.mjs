import test from 'node:test';
import assert from 'node:assert/strict';
import { open, button, value, status, clicks } from './helpers.mjs';

test('safety and settings', { concurrency: 3 }, async (t) => {
  const it = (name, opts, fn) => t.test(name, async () => {
    const app = await open(opts);
    try { await fn(app); } finally { await app.close(); }
  });
  const stopsWith = (mode, text, count, followed) =>
    it(`stops on: ${mode}`, {}, async (app) => {
      const p = await app.list(`n=6&mode=${mode}`);
      await button(p).click();
      await status(p, text);
      assert.equal(await value(p, 'followed'), String(followed));
      await p.waitForTimeout(1500);
      assert.equal((await clicks(p)).length, count, 'no clicks after stopping');
      assert.equal((await app.storage()).daily?.count ?? 0, followed);
    });
  await Promise.all([
    stopsWith('limit', 'warning or limit', 2, 1),
    stopsWith('dead', 'did not accept', 2, 0),
    stopsWith('revert', 'did not accept', 2, 0),
    it('stops when X asks for login', {}, async (app) => {
      const p = await app.list('n=6&mode=login');
      await button(p).click();
      await status(p, 'log in or verify');
      await p.waitForTimeout(2500);
      assert.equal((await clicks(p)).length, 2);
      assert.equal((await app.storage()).daily.count, 1);
    }),
    it('says so when no accounts are recognised', {}, async (app) => {
      const p = await app.list('n=5&mode=unknown');
      await button(p).click();
      await status(p, 'No accounts found');
      assert.match(await p.locator('#follow-auto-panel .detail').textContent(), /old:0 new:0/);
    }),
    it('panel timer is saved, used, and kept within limits', { fast: false }, async (app) => {
      const p = await app.list('n=3');
      const timer = p.locator('#follow-auto-panel .timer input');
      await timer.fill('5');
      await timer.press('Tab');
      await p.waitForFunction(() => document.querySelector('#follow-auto-panel').shadowRoot.querySelector('input').value === '15');
      await timer.fill('90');
      await timer.press('Tab');
      await p.waitForTimeout(300);
      assert.equal((await app.storage()).settings.delaySec, 90);
      await p.bringToFront();
      await button(p).click();
      await status(p, 'Waiting');
      const next = parseInt(await value(p, 'next'), 10);
      assert.ok(next > 75 && next <= 90, String(next));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/panel2.png` });
    }),
    it('timer changed during a run is used from the next wait', { settings: { delaySec: 4 } }, async (app) => {
      const p = await app.list('n=4');
      await button(p).click();
      await status(p, 'Waiting');
      const timer = p.locator('#follow-auto-panel .timer input');
      await timer.fill('1');
      await timer.press('Tab');
      await status(p, 'Finished');
      const t = await p.evaluate(() => window.times);
      assert.equal(t.length, 4);
      assert.ok(t[1] - t[0] >= 3900, `current wait is kept: ${t}`);
      assert.ok(t[3] - t[2] < 3500, `next wait is shorter: ${t}`);
    }),
    it('reports a list X could not load', {}, async (app) => {
      const p = await app.list('n=0&mode=listerror');
      await button(p).click();
      await status(p, 'could not load');
    }),
    it('runs in one tab only', { settings: { delaySec: 8 } }, async (app) => {
      const a = await app.list('n=5');
      const b = await app.list('n=5');
      await button(a).click();
      await status(a, 'Waiting');
      await button(b).click();
      await status(b, 'another tab');
      assert.deepEqual(await clicks(b), []);
    }),
    it('panel follows page changes, and leaving stops the run', { settings: { delaySec: 5 } }, async (app) => {
      const p = await app.list('n=5', 'https://x.com/home');
      const go = (u) => p.evaluate((x) => history.pushState({}, '', x), u);
      await p.waitForTimeout(800);
      assert.equal(await button(p).count(), 0);
      await go('/someone/following');
      await button(p).click();
      await status(p, 'Waiting');
      await go('/home');
      await button(p).waitFor({ state: 'detached' });
      await p.waitForTimeout(5500);
      assert.equal((await clicks(p)).length, 1);
    }),
    it('a click made by page code cannot start it', {}, async (app) => {
      const p = await app.list('n=3');
      await button(p).waitFor();
      await p.evaluate(() => document.querySelector('#follow-auto-panel').shadowRoot.querySelector('button').click());
      await p.waitForTimeout(1500);
      assert.deepEqual(await clicks(p), []);
    }),
    it('works on twitter.com and verified_followers', {}, async (app) => {
      const p = await app.list('n=1', 'https://twitter.com/someone/verified_followers');
      await button(p).click();
      await status(p, 'Finished');
      assert.equal((await clicks(p)).length, 1);
    }),
    it('unchanged extension: popup limits, Arabic, 15 second minimum', { fast: false }, async (app) => {
      const pop = await app.popup();
      await pop.locator('[name=delaySec]').fill('1');
      await pop.locator('[name=maxDay]').fill('9999');
      await pop.locator('[name=maxRun]').fill('');
      await pop.locator('[name=lang]').selectOption('ar');
      await pop.locator('form button').click();
      await pop.locator('#msg').filter({ hasText: 'تم الحفظ' }).waitFor();
      assert.equal(await pop.locator('[name=delaySec]').inputValue(), '15');
      assert.equal(await pop.locator('[name=maxDay]').inputValue(), '400');
      assert.equal(await pop.locator('[name=maxRun]').inputValue(), '20');
      assert.equal(await pop.locator('html').getAttribute('dir'), 'rtl');
      if (process.env.SHOTS) await pop.screenshot({ path: `${process.env.SHOTS}/popup.png` });
      const p = await app.list('n=2');
      await button(p).click();
      await status(p, 'انتظار');
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/panel.png` });
      await status(p, 'انتهى', 45000);
      const times = await p.evaluate(() => window.times);
      assert.ok(times[1] - times[0] >= 14900, String(times));
    }),
  ]);
});

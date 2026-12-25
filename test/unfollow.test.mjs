import test from 'node:test';
import assert from 'node:assert/strict';
import { open, button, unfollow, value, status } from './helpers.mjs';

const URL = 'https://x.com/someone/following';
const done = (p) => p.evaluate(() => window.unfollowed);
const startUnfollow = async (p) => { await unfollow(p).click(); await unfollow(p).click(); };

test('unfollow', { concurrency: 3 }, async (t) => {
  const it = (name, opts, fn) => t.test(name, async () => {
    const app = await open(opts);
    try { await fn(app); } finally { await app.close(); }
  });
  const all = 'followed=0,1,2,3,4';
  await Promise.all([
    it('unfollows, keeps people who follow me, skips the rest', {}, async (app) => {
      const p = await app.list(`n=6&${all}&mutual=1,3`, URL);
      await startUnfollow(p);
      await status(p, 'Finished');
      assert.deepEqual(await done(p), ['100', '102', '104']);
      assert.deepEqual(await p.evaluate(() => window.asks), ['100', '102', '104']);
      assert.equal(await value(p, 'followed'), '3');
      assert.equal(await p.locator('#follow-auto-panel .count').textContent(), 'Unfollowed');
      assert.equal((await app.storage()).daily.count, 3);
    }),
    it('unfollows everyone when that setting is off', { settings: { keepFollowers: false } }, async (app) => {
      const p = await app.list('n=3&followed=0,1,2&mutual=1', URL);
      await startUnfollow(p);
      await status(p, 'Finished');
      assert.deepEqual(await done(p), ['100', '101', '102']);
    }),
    it('one click only asks, and the question expires', {}, async (app) => {
      const p = await app.list(`n=5&${all}`, URL);
      await unfollow(p).click();
      await status(p, 'This unfollows');
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/unfollow.png` });
      await p.waitForTimeout(6500);
      await status(p, 'Ready');
      await unfollow(p).click();
      await p.waitForTimeout(1500);
      assert.deepEqual(await p.evaluate(() => window.asks), []);
    }),
    it('button is only on Following lists, and not for page code', {}, async (app) => {
      const a = await app.list(`n=5&${all}`);
      await button(a).waitFor();
      assert.equal(await unfollow(a).isVisible(), false);
      const b = await app.list(`n=5&${all}`, URL);
      await unfollow(b).waitFor();
      await b.evaluate(() => { const u = document.querySelector('#follow-auto-panel').shadowRoot.querySelector('.unfollow'); u.click(); u.click(); });
      await b.waitForTimeout(1500);
      assert.deepEqual(await b.evaluate(() => window.asks), []);
    }),
    it('never confirms a box about another account', {}, async (app) => {
      const p = await app.list(`n=5&${all}&mode=wrongbox`, URL);
      await startUnfollow(p);
      await status(p, 'did not accept');
      assert.deepEqual(await done(p), []);
    }),
    it('stops when X does not show its box', {}, async (app) => {
      const p = await app.list(`n=5&${all}&mode=nobox`, URL);
      await startUnfollow(p);
      await status(p, 'did not accept');
      assert.equal((await p.evaluate(() => window.asks)).length, 2);
      assert.equal((await app.storage()).daily, undefined);
    }),
    it('stops on an unknown message in another language', {}, async (app) => {
      const p = await app.list(`n=5&${all}&mode=unlimit`, URL);
      await startUnfollow(p);
      await status(p, 'warning or limit');
      assert.equal((await done(p)).length, 1);
    }),
    it('uses the timer, the run limit and Stop', { settings: { delaySec: 3, maxRun: 2 } }, async (app) => {
      const p = await app.list(`n=5&${all}`, URL);
      await startUnfollow(p);
      await status(p, 'one run');
      assert.equal((await done(p)).length, 2);
      const times = await p.evaluate(() => window.times);
      assert.ok(times.at(-1) - times[0] >= 2900, String(times));
      await startUnfollow(p);
      await status(p, 'Waiting');
      await button(p).click();
      await status(p, 'Stopped by you', 1000);
      assert.equal((await done(p)).length, 2);
    }),
    it('works with X in Arabic', {}, async (app) => {
      const p = await app.list('lang=ar&n=3&followed=0,1,2&mutual=1', URL);
      await startUnfollow(p);
      await status(p, 'Finished');
      assert.deepEqual(await done(p), ['100', '102']);
    }),
    it('works on the old X layout', {}, async (app) => {
      const p = await app.list('layout=old&n=3&followed=0,1,2&mutual=1', URL);
      await startUnfollow(p);
      await status(p, 'Finished');
      assert.deepEqual(await done(p), ['100', '102']);
    }),
  ]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { open, button, value, status, clicks } from './helpers.mjs';


test('following', { concurrency: 3 }, async (t) => {
  const it = (name, opts, fn) => t.test(name, async () => {
    const app = await open(opts);
    try { await fn(app); } finally { await app.close(); }
  });
  await Promise.all([
    it('one click follows the list; skips followed, requested and the sidebar', {}, async (app) => {
      const p = await app.list('n=6&followed=1&requested=3&private=4');
      await button(p).waitFor();
      await p.waitForTimeout(1500);
      assert.deepEqual(await clicks(p), [], 'must not start by itself');
      await button(p).click();
      await status(p, 'Finished');
      assert.deepEqual(await clicks(p), ['100', '102', '104', '105']);
      assert.equal(await value(p, 'followed'), '4');
      assert.equal(await value(p, 'skipped'), '2');
      assert.equal(await value(p, 'left'), '46');
    }),
    it('old X layout still works', {}, async (app) => {
      const p = await app.list('layout=old&n=6&followed=1&requested=3&private=4');
      await button(p).click();
      await status(p, 'Finished');
      assert.deepEqual(await clicks(p), ['100', '102', '104', '105']);
      assert.equal(await value(p, 'skipped'), '2');
    }),
    it('old X layout: photo and bio filters', { settings: { skipNoPhoto: true, skipNoBio: true } }, async (app) => {
      const p = await app.list('layout=old&n=4&nophoto=0&nobio=2');
      await button(p).click();
      await status(p, 'Finished');
      assert.deepEqual(await clicks(p), ['101', '103']);
    }),
    it('X in Arabic', {}, async (app) => {
      const p = await app.list('lang=ar&n=4&followed=0&requested=2');
      await button(p).click();
      await status(p, 'Finished');
      assert.deepEqual(await clicks(p), ['101', '103']);
    }),
    it('list inside its own scroll box', { settings: { maxRun: 100 } }, async (app) => {
      const p = await app.list('inner=1&n=20&followed=0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17');
      await button(p).click();
      await status(p, 'Finished', 40000);
      assert.deepEqual(await clicks(p), ['118', '119']);
    }),
    it('waits the chosen delay between follows', { settings: { delaySec: 3 } }, async (app) => {
      const p = await app.list('n=3');
      await button(p).click();
      await status(p, 'Finished');
      const times = await p.evaluate(() => window.times);
      assert.equal(times.length, 3);
      for (let i = 1; i < 3; i++) assert.ok(times[i] - times[i - 1] >= 2900, String(times));
    }),
    it('scrolls to load more rows, each followed once', { settings: { maxRun: 100 } }, async (app) => {
      const p = await app.list('n=22&followed=0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17');
      await button(p).click();
      await status(p, 'Finished', 40000);
      assert.deepEqual(await clicks(p), ['118', '119', '120', '121']);
      assert.equal(await value(p, 'skipped'), '18');
    }),
    it('Stop works during a wait, and Start again keeps the delay', { settings: { delaySec: 8 } }, async (app) => {
      const p = await app.list('n=5');
      await button(p).click();
      await status(p, 'Waiting');
      await button(p).click();
      await status(p, 'Stopped by you', 1000);
      await button(p).click();
      await status(p, 'Waiting');
      assert.equal((await clicks(p)).length, 1);
    }),
    it('stops at the run limit', { settings: { maxRun: 2 } }, async (app) => {
      const p = await app.list('n=5');
      await button(p).click();
      await status(p, 'one run');
      assert.equal((await clicks(p)).length, 2);
    }),
    it('daily limit survives a browser restart', { settings: { maxDay: 2 } }, async (app) => {
      let p = await app.list('n=5');
      await button(p).click();
      await status(p, 'daily limit');
      assert.equal((await clicks(p)).length, 2);
      await app.restart();
      p = await app.list('n=5');
      await button(p).click();
      await status(p, 'daily limit');
      assert.deepEqual(await clicks(p), []);
    }),
    it('yesterday\'s count does not use up today', { settings: { maxDay: 2 }, storage: { daily: { date: '2020-01-01', count: 2 } } }, async (app) => {
      const p = await app.list('n=1');
      await button(p).click();
      await status(p, 'Finished');
      assert.equal((await app.storage()).daily.count, 1);
    }),
    it('skips accounts with no photo or bio when asked', { settings: { skipNoPhoto: true, skipNoBio: true } }, async (app) => {
      const p = await app.list('n=4&nophoto=0&nobio=2');
      await button(p).click();
      await status(p, 'Finished');
      assert.deepEqual(await clicks(p), ['101', '103']);
    }),
  ]);
});

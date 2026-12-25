import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Runs the real page-reading code on every button label X offers, no browser.
const src = (f) => fs.readFileSync(new URL(`../extension/${f}`, import.meta.url), 'utf8');
let buttons = [];
const ctx = vm.createContext({
  document: { querySelectorAll: (s) => (s.includes('aria-label') ? buttons : []) },
  location: { pathname: '/someone/followers' },
});
vm.runInContext(src('labels.js') + src('selectors.js'), ctx);
const FA = vm.runInContext('FA', ctx);
const read = (label, dialog) => {
  buttons = [{ closest: () => null, getAttribute: (k) => (k === 'aria-label' ? label : dialog ? 'dialog' : null) }];
  return FA.page.rows()[0] ?? null;
};
const names = ['a', 'x', '_', '1', 'Follow', 'Unfollow', 'follow', 'de', 'User_100', 'ABCDEFGHIJKLMNO'];

for (const state of ['follow', 'following', 'pending', 'blocked']) {
  test(`every "${state}" label is understood for every kind of name`, () => {
    const wrong = [];
    for (const text of FA.LABELS[state]) {
      for (const name of names) {
        const row = read(text.replace('{h}', name), state !== 'follow');
        if (row?.state !== state || row.id !== name.toLowerCase()) wrong.push(`${text} [${name}] -> ${row?.state}`);
      }
    }
    assert.deepEqual(wrong, []);
  });
}

test('a button that opens a dialog, or has unknown wording, is never "follow"', () => {
  for (const text of FA.LABELS.follow) assert.notEqual(read(text.replace('{h}', 'bob'), true)?.state, 'follow');
  for (const text of ['Block @bob', 'Remove @bob', 'More about @bob', '@bob']) assert.equal(read(text, false), null);
});

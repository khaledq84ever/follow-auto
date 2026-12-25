// Limits, timings and saved settings. Shared by the page panel and the popup.
globalThis.FA = globalThis.FA || {};

FA.LIMITS = {
  delaySec: { min: 15, max: 3600, def: 30 },
  maxRun: { min: 1, max: 100, def: 20 },
  maxDay: { min: 1, max: 400, def: 50 },
};

FA.TIMING = {
  confirmMs: 6000, // how long to wait for the button to change after a click
  settleMs: 2500, // X can undo a follow just after showing it, so check again
  scrollMs: 2000, // wait after each scroll for more accounts
  idleScrolls: 4, // scrolls with nothing new before the list counts as finished
  armMs: 6000, // time to click Unfollow a second time
  maxFailures: 2, // unconfirmed clicks in a row before stopping
};

FA.cleanSettings = (raw = {}) => {
  const out = {
    skipNoPhoto: raw.skipNoPhoto === true,
    skipNoBio: raw.skipNoBio === true,
    keepFollowers: raw.keepFollowers !== false, // on unless switched off
    lang: raw.lang === 'ar' ? 'ar' : 'en',
  };
  for (const [key, { min, max, def }] of Object.entries(FA.LIMITS)) {
    const n = Math.round(Number(raw[key]));
    out[key] = raw[key] == null || raw[key] === '' || !Number.isFinite(n)
      ? def : Math.min(max, Math.max(min, n));
  }
  return out;
};

FA.loadSettings = async () =>
  FA.cleanSettings((await chrome.storage.local.get('settings')).settings);

FA.today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

FA.usedToday = async () => {
  const { daily } = await chrome.storage.local.get('daily');
  return daily?.date === FA.today() ? daily.count : 0;
};

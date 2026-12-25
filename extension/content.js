(() => {
  const { TIMING, page } = FA;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let run = null; // the active run, or null
  let lang = 'en';
  let armedUntil = 0; // Unfollow needs a second click before this time
  const view = { status: 'ready', detail: '', followed: 0, skipped: 0, left: null, next: null };

  // ---------- panel ----------
  const host = document.createElement('div');
  host.id = 'follow-auto-panel';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      .box { position: fixed; bottom: 20px; inset-inline-start: 20px; z-index: 2147483647; width: 250px;
        box-sizing: border-box; padding: 14px; border-radius: 12px; background: #15202b; color: #f7f9f9;
        border: 1px solid #4b5c6b; font: 14px/1.45 system-ui, sans-serif; }
      .row { display: flex; justify-content: space-between; color: #c4ced6; }
      .row b { color: #f7f9f9; font-variant-numeric: tabular-nums; }
      .status { margin: 0 0 8px; overflow-wrap: anywhere; }
      .detail { margin: 0 0 8px; color: #ffd0a1; font-size: 13px; overflow-wrap: anywhere; }
      .timer { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 8px; }
      .timer input { width: 76px; box-sizing: border-box; padding: 5px 7px; border: 1px solid #8899a6;
        border-radius: 6px; background: #fff; color: #15202b; font: 14px system-ui, sans-serif; }
      .timer input:focus-visible { outline: 2px solid #6cc4ff; outline-offset: 1px; }
      .hint { margin: 2px 0 0; color: #c4ced6; font-size: 12px; }
      button { width: 100%; margin-top: 10px; padding: 9px; border: 0; border-radius: 8px; cursor: pointer;
        font: 600 14px system-ui, sans-serif; background: #f7f9f9; color: #15202b; }
      button.stop, button.armed { background: #c62839; color: #fff; }
      button.unfollow:not(.armed) { background: transparent; color: #f7f9f9; border: 1px solid #8899a6; }
      button:focus-visible { outline: 2px solid #6cc4ff; outline-offset: 2px; }
      button:disabled { opacity: .6; cursor: default; }
      [hidden] { display: none; }
    </style>
    <section class="box" aria-label="Follow Auto">
      <p class="status" role="status"></p>
      <p class="detail" dir="auto"></p>
      <div class="row"><span class="count"></span><b data-v="followed"></b></div>
      <div class="row"><span data-t="skipped"></span><b data-v="skipped"></b></div>
      <div class="row"><span data-t="left"></span><b data-v="left"></b></div>
      <div class="row next"><span data-t="next"></span><b data-v="next"></b></div>
      <label class="timer"><span data-t="timer"></span><input type="number" inputmode="numeric"></label>
      <p class="hint" data-t="timerHint"></p>
      <button type="button" class="main"></button>
      <button type="button" class="unfollow"></button>
    </section>`;
  const $ = (s) => root.querySelector(s);
  const button = $('.main');
  const unfollow = $('.unfollow');
  const timer = $('.timer input');

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function render() {
    const t = FA.STRINGS[lang];
    $('.box').dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('.box').lang = lang;
    setText($('.status'), t[run?.stop ? 'stopping' : view.status]);
    setText($('.detail'), view.detail);
    $('.detail').hidden = !view.detail;
    root.querySelectorAll('[data-t]').forEach((el) => setText(el, t[el.dataset.t]));
    setText($('.count'), t[view.mode === 'unfollow' ? 'unfollowed' : 'followed']);
    setText($('[data-v=followed]'), String(view.followed));
    setText($('[data-v=skipped]'), String(view.skipped));
    setText($('[data-v=left]'), view.left == null ? '–' : String(view.left));
    setText($('[data-v=next]'), `${view.next ?? 0}s`);
    $('.next').hidden = view.next == null;
    setText(button, run ? t.stop : t.start);
    button.className = run ? 'main stop' : 'main';
    button.disabled = !!run?.stop;
    const armed = Date.now() < armedUntil;
    unfollow.hidden = !!run || !page.isFollowingPage();
    unfollow.className = armed ? 'unfollow armed' : 'unfollow';
    setText(unfollow, armed ? t.arm : t.unfollow);
  }

  function show(changes) {
    Object.assign(view, changes);
    render();
  }

  async function refresh() {
    const s = await FA.loadSettings();
    lang = s.lang;
    if (root.activeElement !== timer) timer.value = s.delaySec;
    if (run?.settings) run.settings.delaySec = s.delaySec;
    // During a run the limit chosen at Start stays in force.
    const max = run?.settings?.maxDay ?? s.maxDay;
    show({ left: Math.max(0, max - await FA.usedToday()) });
  }

  // ---------- run ----------
  // Thrown to end a run with a reason to show.
  class End extends Error {
    constructor(reason, detail = '') { super(reason); this.reason = reason; this.detail = detail; }
  }

  function check() {
    if (page.needsLogin()) throw new End('login');
    if (run.stop) throw new End('stopped');
    if (location.pathname !== run.path) throw new End('left_page');
    const limit = page.notices().find((n) => page.isLimitText(n.text));
    if (limit) throw new End('blocked', limit.text);
  }

  // Wait in short steps so Stop and warnings are noticed quickly.
  async function waitUntil(time, onTick) {
    for (;;) {
      check();
      const left = time - Date.now();
      if (left <= 0) return;
      onTick?.(Math.ceil(left / 1000));
      await sleep(Math.min(200, left));
    }
  }

  // X does not load rows in a hidden tab, so wait for the user to return.
  async function untilVisible() {
    while (document.hidden) {
      show({ status: 'hidden', next: null });
      await waitUntil(Date.now() + 500);
    }
  }

  // A click cannot be taken back, so this finishes even after Stop is pressed.
  // `before` holds messages already open before the click.
  async function confirmChange(id, before, unfollowing) {
    const end = Date.now() + TIMING.confirmMs;
    const isDone = () => (unfollowing ? page.isUnfollowed(id) : page.isFollowed(id));
    const notice = () => {
      if (page.needsLogin()) throw new End('login');
      for (const { el, text } of page.notices()) {
        if (before.has(el)) continue;
        // X confirms a request to a private account with a message. That is fine.
        const requested = page.isPending(id) || text.toLowerCase().includes(`@${id}`);
        if (page.isLimitText(text) || !requested) throw new End('blocked', text || '!');
      }
    };
    while (!isDone()) {
      notice();
      if (Date.now() > end) return false;
      await sleep(100);
    }
    const settled = Date.now() + TIMING.settleMs;
    while (Date.now() < settled) {
      notice();
      await sleep(100);
    }
    return isDone();
  }

  // Wait for X's own "Unfollow @name?" box. Stop still works here.
  async function openUnfollowBox(id) {
    const end = Date.now() + TIMING.confirmMs;
    while (Date.now() < end) {
      const go = page.unfollowConfirm(id);
      check();
      if (go) return go;
      await sleep(100);
    }
    return null;
  }

  async function countFollow() {
    const count = await FA.usedToday() + 1;
    await chrome.storage.local.set({ daily: { date: FA.today(), count } });
    show({ followed: view.followed + 1, left: Math.max(0, run.settings.maxDay - count) });
  }

  async function processList(unfollowing) {
    const s = run.settings = await FA.loadSettings();
    const seen = new Set();
    let idle = 0;
    let failures = 0;
    let found = false;
    page.scrollToTop();

    for (;;) {
      check();
      if (await FA.usedToday() >= s.maxDay) throw new End('dayLimit');
      if (view.followed >= s.maxRun) throw new End('runLimit');
      await untilVisible();

      const rows = page.rows().filter((r) => !seen.has(r.id));
      found ||= rows.length > 0;
      let target = null;
      for (const row of rows) {
        const skip = unfollowing
          ? row.state !== 'following' || (s.keepFollowers && page.followsMe(row))
          : row.state !== 'follow' ||
            (s.skipNoPhoto && !page.hasPhoto(row)) ||
            (s.skipNoBio && !page.hasBio(row));
        if (!skip) { target = row; break; }
        seen.add(row.id);
        view.skipped++;
      }

      if (!target) {
        idle = rows.length ? 0 : idle + 1;
        if (page.listFailed()) throw new End('listError');
        if (idle > TIMING.idleScrolls) throw found ? new End('done') : new End('notFound', page.describe());
        show({ status: 'working', next: null });
        page.scrollDown();
        await waitUntil(Date.now() + TIMING.scrollMs);
        continue;
      }
      idle = 0;

      // The last follow time is saved, so Stop then Start cannot skip the delay.
      const { lastFollowAt = 0 } = await chrome.storage.local.get('lastFollowAt');
      const waitMs = Math.min(s.delaySec * 1000, lastFollowAt + s.delaySec * 1000 - Date.now());
      if (waitMs > 0) {
        await waitUntil(Date.now() + waitMs, (next) => show({ status: 'waiting', next }));
        show({ next: null });
        continue; // the page may have changed while waiting: look again
      }

      check();
      seen.add(target.id);
      show({ status: unfollowing ? 'unfollowing' : 'following', next: null });
      target.button.scrollIntoView({ block: 'center' });
      await chrome.storage.local.set({ lastFollowAt: Date.now() });
      check();
      // X may have redrawn the row: never click anything but this account's button.
      const now = page.find(target.id);
      if (now?.state !== (unfollowing ? 'following' : 'follow')) {
        seen.delete(target.id);
        continue;
      }
      const before = new Set(page.notices().map((n) => n.el));
      now.button.click();
      let clicked = true;
      if (unfollowing) {
        const go = await openUnfollowBox(target.id);
        for (const n of page.notices()) before.add(n.el);
        clicked = !!go;
        go?.click();
      }
      if (clicked && await confirmChange(target.id, before, unfollowing)) {
        failures = 0;
        await countFollow();
      } else if (++failures >= TIMING.maxFailures) {
        throw new End('failed');
      }
    }
  }

  async function start(mode) {
    armedUntil = 0;
    run = { stop: false, path: location.pathname, settings: null };
    show({ mode, status: 'working', detail: '', followed: 0, skipped: 0, next: null });
    let end;
    try {
      // The browser frees this lock by itself if the tab closes.
      await navigator.locks.request('follow-auto', { ifAvailable: true }, async (lock) => {
        if (!lock) throw new End('busy');
        await processList(mode === 'unfollow');
      });
    } catch (e) {
      end = e instanceof End ? e : new End('error', String(e?.message ?? e));
    }
    run = null;
    show({ status: end.reason, detail: end.detail, next: null });
  }

  button.addEventListener('click', (e) => {
    if (!e.isTrusted) return; // only a real click by the user, not the page
    if (run) { run.stop = true; render(); } else start('follow');
  });

  unfollow.addEventListener('click', (e) => {
    if (!e.isTrusted || run) return;
    if (Date.now() < armedUntil) { start('unfollow'); return; }
    armedUntil = Date.now() + TIMING.armMs;
    show({ status: 'armed', detail: '' });
    setTimeout(() => {
      if (!run && view.status === 'armed') show({ status: 'ready' });
    }, TIMING.armMs + 50);
  });

  timer.addEventListener('change', async () => {
    const { settings } = await chrome.storage.local.get('settings');
    const saved = FA.cleanSettings({ ...settings, delaySec: timer.value });
    timer.value = saved.delaySec; // show the value really used
    await chrome.storage.local.set({ settings: saved });
  });
  // Typing in the timer must not trigger X's keyboard shortcuts.
  for (const type of ['keydown', 'keypress', 'keyup']) {
    host.addEventListener(type, (e) => e.stopPropagation());
  }

  // ---------- page changes ----------
  // X switches pages without reloading, so watch the address.
  let lastPath = null;
  function sync() {
    // On a login page, keep the panel so the reason for stopping can be read.
    const wanted = page.isListPage() || (view.status === 'login' && page.needsLogin());
    if (wanted && !host.isConnected) document.documentElement.append(host);
    if (!wanted && !run && host.isConnected) host.remove();
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      armedUntil = 0;
      if (!run && page.isListPage()) {
        show({ mode: 'follow', status: 'ready', detail: '', followed: 0, skipped: 0, next: null });
        refresh().catch(() => {});
      }
    }
  }
  chrome.storage.onChanged.addListener(() => refresh().catch(() => {}));
  setInterval(sync, 300);
  sync();
})();

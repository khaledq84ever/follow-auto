// Everything that depends on how X builds its page. If X changes, fix it here.
// X has two layouts: a new one, and an older one that marks rows "UserCell".
globalThis.FA = globalThis.FA || {};

(() => {
  const LIST = /^\/([A-Za-z0-9_]{1,15})\/(followers|following|verified_followers|followers_you_follow)\/?$/;
  const SIDE = 'aside, [data-testid="sidebarColumn"], [role="dialog"], [role="alertdialog"]';
  const clean = (s) => (s ?? '').replace(/[\u200e\u200f\u2066-\u2069]/g, '').trim();
  const sets = Object.fromEntries(Object.entries(FA.LABELS).map(([k, v]) => [k, new Set(v)]));

  // Two of X's translations of "cancel request" leave out the @ and end with the name.
  const noAt = FA.LABELS.pending.filter((t) => !t.includes('@') && t.endsWith('{h}')).map((t) => t.slice(0, -3));

  // ----- new layout: the button is known only by its label, "Follow @name" -----
  function readButton(button) {
    const label = clean(button.getAttribute('aria-label'));
    const start = noAt.find((t) => label.startsWith(t));
    if (start && /^\w{1,15}$/.test(label.slice(start.length))) {
      return { id: label.slice(start.length).toLowerCase(), state: 'pending', button };
    }
    const m = /@([A-Za-z0-9_]{1,15})|([A-Za-z0-9_]{1,15})@/.exec(label);
    if (!m) return null;
    const name = m[1] ?? m[2];
    // Cut the name out by position: "Follow @Follow" is a real possibility.
    const at = m.index + (m[1] ? 1 : 0);
    const text = `${label.slice(0, at)}{h}${label.slice(at + name.length)}`;
    // Every button that undoes something opens a dialog first. Follow does not.
    const undo = button.getAttribute('aria-haspopup') === 'dialog';
    let state = null;
    if (!undo && sets.follow.has(text)) state = 'follow';
    else if (sets.pending.has(text)) state = 'pending';
    else if (sets.blocked.has(text)) state = 'blocked';
    else if (sets.following.has(text)) state = 'following';
    return state && { id: name.toLowerCase(), state, button };
  }

  function newRows() {
    const owner = LIST.exec(location.pathname)?.[1].toLowerCase();
    return [...document.querySelectorAll('button[aria-label], [role="button"][aria-label]')]
      .filter((b) => !b.closest(SIDE))
      .map(readButton)
      .filter((r) => r && r.id !== owner); // the owner's own button is not in the list
  }

  // The row is the largest block around the button with no other account's button.
  function newCell(row) {
    const others = newRows().filter((r) => r.id !== row.id).map((r) => r.button);
    let cell = row.button;
    while (cell.parentElement && !cell.parentElement.matches('main, body') &&
      !others.some((b) => cell.parentElement.contains(b))) {
      cell = cell.parentElement;
      if (cell.matches('li, [data-index], [role="listitem"]')) break;
    }
    return cell;
  }

  // ----- old layout: "12345-follow", "12345-unfollow", "12345-cancel" -----
  const OLD = { follow: 'follow', unfollow: 'following', cancel: 'pending', unblock: 'blocked' };
  const oldCells = () => [...document.querySelectorAll('[data-testid="UserCell"]')].filter((c) => !c.closest(SIDE));

  function oldRows() {
    return oldCells().map((cell) => {
      for (const el of cell.querySelectorAll('[data-testid]')) {
        const m = /^(\d+)-(follow|unfollow|cancel|unblock)$/.exec(el.dataset.testid);
        if (m) return { id: m[1], state: OLD[m[2]], button: el, cell };
      }
      return null;
    }).filter(Boolean);
  }

  const rows = () => (oldCells().length ? oldRows() : newRows());
  const state = (id) => rows().find((r) => r.id === id)?.state ?? null;

  FA.page = {
    isFollowingPage: () => LIST.exec(location.pathname)?.[2] === 'following',
    isListPage: (path = location.pathname) => LIST.test(path),
    rows,
    find: (id) => rows().find((r) => r.id === id) ?? null,
    isFollowed: (id) => ['following', 'pending'].includes(state(id)),
    // The row can also disappear once the account is unfollowed.
    isUnfollowed: (id) => !['following', 'pending'].includes(state(id)) && !FA.page.unfollowConfirm(id),
    isPending: (id) => state(id) === 'pending',

    hasPhoto: (row) => ![...(row.cell ?? newCell(row)).querySelectorAll('img')]
      .some((i) => i.src.includes('default_profile')),

    followsMe: (row) => [...(row.cell ?? newCell(row)).querySelectorAll('*')].some((el) =>
      el.dataset.testid === 'userFollowIndicator' ||
      (!el.closest('a, button') || el.closest('a, button') === row.cell) && sets.followsYou.has(clean(el.textContent))),

    // X asks before unfollowing. Return that box's own Unfollow button, and
    // only when the box is about this account.
    unfollowConfirm(id) {
      const old = document.querySelector('[data-testid="confirmationSheetConfirm"]');
      if (old && oldCells().length) return old;
      for (const box of document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) {
        const text = clean(box.textContent).toLowerCase();
        const named = FA.LABELS.unfollowTitle.some((t) => text.includes(t.replace('{h}', id).toLowerCase()));
        const go = [...box.querySelectorAll('button')].find((b) => sets.unfollowButton.has(clean(b.textContent)));
        if (named && go) return go;
      }
      return null;
    },

    // The bio has no mark of its own: it is the text left after names,
    // buttons, badges and hidden notes are taken away.
    hasBio(row) {
      const cell = row.cell ?? newCell(row);
      const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement;
        const text = clean(walk.currentNode.data);
        const control = el.closest('a, button, [role="button"]');
        if (!text || sets.followsYou.has(text) || /^@\w{1,15}$/.test(text)) continue;
        if (control && control !== cell && cell.contains(control)) continue;
        if (el.closest('[aria-hidden="true"], .sr-only, [data-testid="userFollowIndicator"]')) continue;
        if (el.getClientRects().length) return true;
      }
      return false;
    },

    // Works whether the window or a box inside the page scrolls.
    scrollToTop() {
      for (let el = rows()[0]?.button.parentElement; el; el = el.parentElement) {
        if (el.scrollTop > 0) el.scrollTop = 0;
      }
      window.scrollTo(0, 0);
    },
    scrollDown() {
      const last = rows().at(-1);
      if (last) last.button.scrollIntoView({ block: 'start' });
      else window.scrollBy(0, Math.round(innerHeight * 0.8));
    },

    needsLogin: () =>
      /^\/(login|account\/access|i\/flow\/)/.test(location.pathname) ||
      [...document.querySelectorAll('iframe')].some((f) =>
        /arkoselabs|funcaptcha|recaptcha|hcaptcha/i.test(f.src) && f.getClientRects().length > 0),

    // Messages and pop-ups on the page now.
    notices: () => [...document.querySelectorAll(
      '[data-testid="toast"], [data-sonner-toast], [role="dialog"], [role="alertdialog"]')]
      .filter((el) => !el.closest('aside') && el.getClientRects().length)
      .map((el) => ({ el, text: clean(el.textContent).slice(0, 400) })),

    // X's real messages in every language, then common words as a backup.
    isLimitText: (text) => FA.LABELS.warnings.some((w) => text.includes(w)) ||
      /limit|unable to follow|unusual|suspicious|automated|suspend|locked|try again|الحد|لا يمكنك|غير معتاد|مشبوه|آلي|تعليق|مقفل|حاول مرة|المحاولة/i.test(text),

    listFailed: () => [...document.querySelectorAll('button, [role="button"]')]
      .some((b) => !b.closest(SIDE) && sets.retry.has(clean(b.textContent))),

    // Shown when no accounts are recognised. Counts only, no names.
    describe: () => `old:${oldCells().length} new:${newRows().length} @:${
      document.querySelectorAll('[aria-label*="@"]').length} buttons:${
      document.querySelectorAll('button, [role="button"]').length} lang:${document.documentElement.lang || '?'}`,
  };
})();

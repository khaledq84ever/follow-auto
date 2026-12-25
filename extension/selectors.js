// Everything that depends on how X builds its page. If X changes, fix it here.
globalThis.FA = globalThis.FA || {};

FA.page = {
  isListPage: (path = location.pathname) =>
    /^\/[A-Za-z0-9_]{1,15}\/(followers|following|verified_followers)\/?$/.test(path),

  // Rows in the main column only, so the "Who to follow" sidebar is never used.
  cells: () => [...document.querySelectorAll(
    '[data-testid="primaryColumn"] [data-testid="UserCell"]')]
    .filter((c) => !c.closest('aside, [data-testid="sidebarColumn"]')),

  // Button ids look like "12345-follow", "12345-unfollow" or "12345-cancel".
  read(cell) {
    for (const el of cell.querySelectorAll('[data-testid]')) {
      const m = /^(\d+)-(follow|unfollow|cancel|unblock)$/.exec(el.dataset.testid);
      if (m) return { id: m[1], state: m[2], button: el, cell };
    }
    return null;
  },

  isFollowed: (id) => !!document.querySelector(
    `[data-testid="primaryColumn"] :is([data-testid="${id}-unfollow"], [data-testid="${id}-cancel"])`),

  hasPhoto: (cell) => {
    const img = cell.querySelector('img[src*="profile_images"], img[src*="default_profile"]');
    return !!img && !img.src.includes('default_profile');
  },

  // The bio has no test id: it is the text outside links, buttons and badges.
  hasBio: (cell) => [...cell.querySelectorAll('[dir="auto"]')].some((el) => {
    const control = el.closest('a, button, [role="button"]');
    if (control && control !== cell && cell.contains(control)) return false;
    if (el.closest('[data-testid="userFollowIndicator"]')) return false;
    if (el.id && cell.querySelector(`[aria-describedby~="${CSS.escape(el.id)}"]`)) return false;
    return el.textContent.trim() !== '' || !!el.querySelector('img[alt]');
  }),

  needsLogin: () =>
    /^\/(login|account\/access|i\/flow\/)/.test(location.pathname) ||
    [...document.querySelectorAll('iframe')].some((f) =>
      /arkoselabs|funcaptcha|recaptcha|hcaptcha/i.test(f.src) && f.getClientRects().length > 0),

  notice: () => {
    const el = document.querySelector(
      '[data-testid="toast"], [role="dialog"], [data-testid="confirmationSheetDialog"]');
    return el ? el.textContent.trim().slice(0, 200) || '!' : null;
  },

  isLimitText: (text) =>
    /limit|unable to follow|unusual|suspicious|automated|suspend|locked|try again|الحد|لا يمكنك|غير معتاد|مشبوه|آلي|تعليق|مقفل|حاول مرة|المحاولة/i.test(text),

  listFailed: () => [...document.querySelectorAll('[data-testid="primaryColumn"] [role="button"], [data-testid="primaryColumn"] button')]
    .some((b) => /^(retry|try again|إعادة المحاولة)$/i.test(b.textContent.trim())),
};

const form = document.querySelector('form');
const msg = document.getElementById('msg');

function translate(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = FA.STRINGS[lang][el.dataset.t];
}

function fill(s) {
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = s[el.name];
    else el.value = s[el.name];
    const limit = FA.LIMITS[el.name];
    if (limit) { el.min = limit.min; el.max = limit.max; }
  }
  translate(s.lang);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = {};
  for (const el of form.elements) {
    if (el.name) raw[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  const settings = FA.cleanSettings(raw);
  await chrome.storage.local.set({ settings });
  fill(settings); // show the values really saved, after limits are applied
  msg.textContent = FA.STRINGS[settings.lang].saved;
});

(async () => {
  fill(await FA.loadSettings());
  document.getElementById('used').textContent = await FA.usedToday();
})();

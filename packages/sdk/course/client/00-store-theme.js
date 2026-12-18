function esc(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch],
  );
}

const courseData = window.__LINEAR_COURSE_DATA__ || null;
const courseId =
  courseData?.courseId ||
  document.querySelector('[data-course-id]')?.dataset.courseId ||
  'linear-course';
const storageKey = `linearbits:course-study:${courseId}`;

const entryRoot = `${storageKey}:entry:`;
const sections = ['completed', 'bookmarks', 'notes', 'cards'];
const emptyStore = () => ({ completed: {}, bookmarks: {}, notes: {}, cards: {}, theme: '' });
let revision = '';
let baseText = null;
let refreshCardQueue = () => {};
const entryPrefix = () => `${entryRoot}${revision}:`;
const pending = new Map();

function applyEntry(target, section, id, value) {
  if (section === 'theme') target.theme = value || '';
  else if (sections.includes(section)) {
    if (value === null) delete target[section][id];
    else target[section][id] = value;
  }
}

function loadStore(raw) {
  const result = emptyStore();
  try {
    baseText = raw === undefined ? localStorage.getItem(storageKey) : raw;
    const base = JSON.parse(baseText || '{}') || {};
    if (revision !== (base.revision || '')) pending.clear();
    revision = base.revision || '';
    result.theme = base.theme || '';
    for (const section of sections) {
      if (base[section] && typeof base[section] === 'object') result[section] = base[section];
    }
    const prefix = entryPrefix();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const [section, id] = JSON.parse(key.slice(prefix.length));
        applyEntry(result, section, id, JSON.parse(localStorage.getItem(key)));
      } catch {
        /* A malformed entry must not discard the rest of the course. */
      }
    }
    for (const entry of pending.values()) applyEntry(result, ...entry);
  } catch {
    /* The current page can still be used without browser storage. */
  }
  return result;
}

let store = loadStore();

function showSaveError(failed) {
  let message = document.querySelector('[data-study-save-error]');
  if (!failed) {
    message?.remove();
    return;
  }
  if (message) return;
  message = document.createElement('p');
  message.dataset.studySaveError = '';
  message.setAttribute('role', 'status');
  message.textContent =
    'Could not save your study changes on this device. Keep this page open and free up browser storage.';
  (document.querySelector('main') || document.body).prepend(message);
}

function saveStore(section, id = '') {
  const value = section === 'theme' ? store.theme : (store[section][id] ?? null);
  try {
    const latest = localStorage.getItem(storageKey);
    if (latest !== baseText) {
      store = loadStore(latest);
      applyEntry(store, section, id, value);
    }
  } catch {
    /* The write below reports unavailable storage. */
  }
  pending.set(JSON.stringify([section, id]), [section, id, value]);
  for (const [key, entry] of pending) {
    try {
      localStorage.setItem(entryPrefix() + key, JSON.stringify(entry[2]));
      pending.delete(key);
    } catch {
      /* Keep this entry for the next save. */
    }
  }
  showSaveError(pending.size > 0);
  if (section === 'completed' || section === 'bookmarks') refreshProgressUi();
}

function resetProgress() {
  const nextRevision = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  const next = { ...emptyStore(), theme: store.theme, revision: nextRevision };
  const oldPrefix = entryPrefix();
  const serialized = JSON.stringify(next);
  try {
    localStorage.setItem(storageKey, serialized);
  } catch {
    showSaveError(true);
    return;
  }
  baseText = serialized;
  revision = nextRevision;
  pending.clear();
  store = next;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(oldPrefix)) localStorage.removeItem(key);
  }
  showSaveError(false);
  refreshProgressUi();
}

window.addEventListener('storage', (event) => {
  let section, id;
  if (event.key === null || event.key === storageKey) {
    store = loadStore();
    showSaveError(pending.size > 0);
  } else {
    if (!event.key.startsWith(entryPrefix())) return;
    const key = event.key.slice(entryPrefix().length);
    if (pending.has(key)) return;
    try {
      [section, id] = JSON.parse(key);
      applyEntry(store, section, id, JSON.parse(event.newValue));
    } catch {
      return;
    }
  }
  if (!section || section === 'theme') applyTheme(store.theme);
  if (!section || section === 'completed' || section === 'bookmarks') refreshProgressUi();
  if (!section || section === 'cards') refreshCardQueue();
  if (!section || section === 'notes') {
    for (const input of document.querySelectorAll('[data-note-input]')) {
      if ((!id || input.dataset.noteInput === id) && document.activeElement !== input)
        input.value = store.notes[input.dataset.noteInput] || '';
    }
  }
});

// --- Theme Switcher (System / Light / Dark / Calm) ---
const themes = ['', 'light', 'dark', 'calm'];
const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)');
function redrawCanvases() {
  for (const canvas of document.querySelectorAll('canvas[data-scene]')) draw(canvas);
  for (const canvas of document.querySelectorAll('canvas[data-calc-canvas]')) {
    canvas.dispatchEvent(new Event('redraw'));
  }
}
systemDark?.addEventListener('change', () => {
  if (!store.theme) redrawCanvases();
});

function applyTheme(theme) {
  if (!themes.includes(theme)) theme = store.theme = '';
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  const themeName = theme ? theme[0].toUpperCase() + theme.slice(1) : 'Auto';
  for (const btn of document.querySelectorAll('[data-cycle-theme]')) {
    const label = btn.querySelector('[data-theme-label]');
    if (label) label.textContent = `Theme: ${themeName}`;
    else btn.textContent = `Theme: ${themeName}`;
    btn.setAttribute('aria-label', `Switch theme, ${themeName}`);
  }
  redrawCanvases();
}
applyTheme(store.theme);
for (const btn of document.querySelectorAll('[data-cycle-theme]')) {
  btn.addEventListener('click', () => {
    const next = themes[(themes.indexOf(store.theme) + 1) % themes.length];
    store.theme = next;
    applyTheme(next);
    saveStore('theme');
  });
}

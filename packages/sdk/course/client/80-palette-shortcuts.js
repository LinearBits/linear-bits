// --- 12. Global Command Palette (⌘K / /) & Shortcuts Help (?) ---
function resolveFromRoot(targetHref) {
  const assetLink = document.querySelector('link[href*="course.css"]')?.getAttribute('href') || 'assets/course.css';
  const rootPrefix = assetLink.replace(/assets\/course\.css$/, '');
  return `${rootPrefix}${targetHref}`;
}

let paletteDialog = null;
function openPalette() {
  if (!courseData?.searchIndex?.length) {
    document.querySelector('#search')?.focus();
    return;
  }
  if (!paletteDialog) {
    paletteDialog = document.createElement('dialog');
    paletteDialog.className = 'suite-dialog';
    paletteDialog.innerHTML = `<div class="roadmap-head"><strong>Quick Jump across ${esc(courseData.courseTitle)}</strong><button type="button" class="suite-btn" data-close-dialog>Esc</button></div>
      <input type="search" data-palette-input placeholder="Search topics, lessons, problems, glossary, workbench…">
      <ul class="palette-results" data-palette-list></ul>`;
    document.body.append(paletteDialog);
    paletteDialog.querySelector('[data-close-dialog]')?.addEventListener('click', () => paletteDialog.close());
    const inp = paletteDialog.querySelector('[data-palette-input]');
    const listEl = paletteDialog.querySelector('[data-palette-list]');
    const paintResults = () => {
      const q = inp.value.trim().toLowerCase();
      const matches = courseData.searchIndex
        .filter((entry) => !q || `${entry.title} ${entry.summary ?? ''} ${entry.keywords ?? ''} ${entry.topicTitle ?? ''}`.toLowerCase().includes(q))
        .slice(0, 20);
      listEl.innerHTML = matches
        .map(
          (m) => `<li><a href="${esc(resolveFromRoot(m.href))}"><strong>${esc(m.title)}</strong> <small class="badge">${esc(m.kind)} · ${esc(m.topicTitle)}</small></a></li>`,
        )
        .join('');
    };
    inp.addEventListener('input', paintResults);
    paintResults();
  }
  if (shortcutsDialog?.open) shortcutsDialog.close();
  if (paletteDialog.open) {
    paletteDialog.close();
    return;
  }
  paletteDialog.showModal();
  paletteDialog.querySelector('[data-palette-input]')?.focus();
}

let shortcutsDialog = null;
function openShortcuts() {
  if (!shortcutsDialog) {
    shortcutsDialog = document.createElement('dialog');
    shortcutsDialog.className = 'suite-dialog';
    shortcutsDialog.innerHTML = `<div class="roadmap-head"><strong>Keyboard Shortcuts</strong><button type="button" class="suite-btn" data-close-sc>Close</button></div>
      <ul>
        <li><code>⌘K</code> / <code>Ctrl+K</code> or <code>/</code> — Open quick jump search</li>
        <li><code>[</code> / <code>]</code> — Previous / Next course item</li>
        <li><code>Space</code> — Flip active flashcard</li>
        <li><code>1</code>–<code>4</code> — Rate flashcard recall (Again / Hard / Good / Easy)</li>
        <li><code>?</code> — Show this shortcut guide</li>
      </ul>`;
    document.body.append(shortcutsDialog);
    shortcutsDialog.querySelector('[data-close-sc]')?.addEventListener('click', () => shortcutsDialog.close());
  }
  if (paletteDialog?.open) paletteDialog.close();
  if (shortcutsDialog.open) {
    shortcutsDialog.close();
    return;
  }
  shortcutsDialog.showModal();
}

for (const btn of document.querySelectorAll('[data-open-palette]')) btn.addEventListener('click', openPalette);
for (const btn of document.querySelectorAll('[data-open-shortcuts]')) btn.addEventListener('click', openShortcuts);

for (const navigation of document.querySelectorAll('.suite-bar > .suite-nav')) {
  const current = navigation.querySelector('[aria-current="page"]');
  if (!current || !navigation.clientWidth) continue;
  const area = navigation.getBoundingClientRect();
  const item = current.getBoundingClientRect();
  if (item.left < area.left) navigation.scrollLeft += item.left - area.left;
  else if (item.right > area.right) navigation.scrollLeft += item.right - area.right;
}

for (const menu of document.querySelectorAll('.suite-menu')) {
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
}

document.addEventListener('keydown', (e) => {
  const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
    return;
  }
  if (inField) return;
  if (e.key === '/') {
    e.preventDefault();
    openPalette();
  } else if (e.key === '?') {
    e.preventDefault();
    openShortcuts();
  } else if (e.key === '[') {
    document.querySelector('[data-prev-item]')?.click();
  } else if (e.key === ']') {
    document.querySelector('[data-next-item]')?.click();
  }
});

/* Accessible drawer/search wiring (preserved from baseline) */
const docsNavigationTrigger = document.querySelector('.md-header label[for="__drawer"]');
const docsNavigationPanel = document.querySelector('.md-sidebar--primary');
const docsNavigationToggle = document.getElementById('__drawer');

if (docsNavigationTrigger && docsNavigationPanel && docsNavigationToggle) {
  docsNavigationPanel.id ||= 'docs-navigation';
  docsNavigationTrigger.setAttribute('role', 'button');
  docsNavigationTrigger.setAttribute('aria-label', 'Documentation navigation');
  docsNavigationTrigger.setAttribute('aria-controls', docsNavigationPanel.id);
  docsNavigationTrigger.tabIndex = 0;

  const synchronize = () => {
    const compact = docsNavigationTrigger.getClientRects().length > 0;
    const focusWasInside = docsNavigationPanel.contains(document.activeElement);
    const open = docsNavigationToggle.checked;
    docsNavigationTrigger.setAttribute('aria-expanded', String(open));
    docsNavigationPanel.inert = compact && !open;
    if (compact && !open && focusWasInside) docsNavigationTrigger.focus({ preventScroll: true });
  };

  docsNavigationToggle.addEventListener('change', synchronize);
  new ResizeObserver(synchronize).observe(docsNavigationTrigger);
  synchronize();

  docsNavigationTrigger.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    docsNavigationTrigger.click();
    if (!docsNavigationToggle.checked) return;
    requestAnimationFrame(() => {
      if (!docsNavigationToggle.checked) return;
      const destinations = docsNavigationPanel.querySelectorAll('a[href]');
      const visible = Array.from(destinations).filter(
        (link) => link.getClientRects().length && getComputedStyle(link).visibility === 'visible',
      );
      const selected = visible.find((link) =>
        link.matches('[aria-current="page"], .md-nav__link--active'),
      );
      (selected ?? visible[0])?.focus({ preventScroll: true });
    });
  });

  const dismissOnEscape = (event) => {
    if (
      event.key !== 'Escape' ||
      !docsNavigationToggle.checked ||
      !docsNavigationTrigger.getClientRects().length
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    docsNavigationTrigger.click();
    docsNavigationTrigger.focus({ preventScroll: true });
  };

  docsNavigationTrigger.addEventListener('keydown', dismissOnEscape);
  docsNavigationPanel.addEventListener('keydown', dismissOnEscape);

  for (const current of docsNavigationPanel.querySelectorAll('a.md-nav__link--active')) {
    current.setAttribute('aria-current', 'page');
  }

  for (const group of docsNavigationPanel.querySelectorAll(
    'label.md-nav__link[for^="__nav_"], label.md-nav__link[for="__toc"]',
  )) {
    const toggle = group.control;
    const subnav = group.parentElement?.querySelector(':scope > nav');
    if (!(toggle instanceof HTMLInputElement) || !subnav) continue;

    subnav.id ||= `${toggle.id}-links`;
    group.setAttribute('role', 'button');
    group.setAttribute('aria-controls', subnav.id);
    group.tabIndex = 0;
    const back = subnav.querySelector('.md-nav__title');
    if (back) {
      back.tabIndex = 0;
      back.setAttribute('role', 'button');
      back.setAttribute('aria-label', 'Back to previous navigation group');
    }

    const updateGroup = () => {
      group.setAttribute('aria-expanded', String(toggle.checked));
      subnav.inert = !toggle.checked;
    };
    toggle.addEventListener('change', updateGroup);
    updateGroup();

    for (const control of [group, back]) {
      control?.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        control.click();
        if (!toggle.checked) group.focus({ preventScroll: true });
        else if (back?.getClientRects().length) back.focus({ preventScroll: true });
      });
    }
  }
}

const docsSearchTrigger = document.querySelector('.md-header label[for="__search"]');
const docsSearchToggle = document.getElementById('__search');
const docsSearchPanel = document.querySelector('.md-search');

if (docsSearchTrigger && docsSearchToggle && docsSearchPanel) {
  docsSearchPanel.id ||= 'docs-search';
  docsSearchTrigger.setAttribute('role', 'button');
  docsSearchTrigger.setAttribute('aria-label', 'Search documentation');
  docsSearchTrigger.setAttribute('aria-controls', docsSearchPanel.id);
  docsSearchTrigger.tabIndex = 0;

  const syncSearch = () => {
    docsSearchTrigger.setAttribute('aria-expanded', String(docsSearchToggle.checked));
  };
  docsSearchToggle.addEventListener('change', syncSearch);
  syncSearch();

  docsSearchTrigger.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    docsSearchTrigger.click();
    if (docsSearchToggle.checked) docsSearchPanel.querySelector('input')?.focus();
  });

  docsSearchPanel.addEventListener('keydown', (event) => {
    if (
      event.key !== 'Escape' ||
      !docsSearchToggle.checked ||
      !docsSearchTrigger.getClientRects().length
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    docsSearchTrigger.click();
    docsSearchTrigger.focus({ preventScroll: true });
  });

  // Zero-animation Cmd/Ctrl+K search shortcut
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      docsSearchToggle.checked = true;
      docsSearchToggle.dispatchEvent(new Event('change'));
      docsSearchPanel.querySelector('input')?.focus();
    }
  });
}

/* Interactive Sampled-Line Hero Graph Inspector */
const inspectorDataEl = document.getElementById('lb-inspector-data');
const inspectorPathEl = document.getElementById('lb-inspector-path');
const inspectorDescEl = document.getElementById('lb-inspector-desc');
const inspectorLinkEl = document.getElementById('lb-inspector-link');
const bitNodes = document.querySelectorAll('.lb-bit-node[data-node]');

if (inspectorDataEl && inspectorPathEl && inspectorDescEl && inspectorLinkEl && bitNodes.length) {
  let nodeMap = {};
  try {
    nodeMap = JSON.parse(inspectorDataEl.textContent || '{}');
  } catch {
    nodeMap = {};
  }

  const selectNode = (id) => {
    const info = nodeMap[id];
    if (!info) return;
    for (const node of bitNodes) {
      node.classList.toggle('is-active', node.getAttribute('data-node') === id);
    }
    inspectorPathEl.textContent = info.path || '';
    inspectorDescEl.textContent = info.desc || '';
    inspectorLinkEl.textContent = info.label || 'Open guide';
    if (info.href) inspectorLinkEl.setAttribute('href', info.href);
  };

  for (const node of bitNodes) {
    const id = node.getAttribute('data-node');
    node.addEventListener('mouseenter', () => selectNode(id));
    node.addEventListener('click', () => selectNode(id));
    node.addEventListener('focus', () => selectNode(id));
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectNode(id);
      }
    });
  }
}

/* Accessible Tab Switchers (Quickstart Terminal + SDK Card) */
for (const group of document.querySelectorAll('[data-lb-tabs]')) {
  const tabs = Array.from(group.querySelectorAll('[data-lb-tab]'));
  const panels = Array.from(group.querySelectorAll('[data-lb-panel]'));
  if (!tabs.length || !panels.length) continue;

  const activate = (targetKey, focusTab = false) => {
    for (const tab of tabs) {
      const selected = tab.getAttribute('data-lb-tab') === targetKey;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus({ preventScroll: true });
    }
    for (const panel of panels) {
      panel.hidden = panel.getAttribute('data-lb-panel') !== targetKey;
    }
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab.getAttribute('data-lb-tab')));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      activate(next.getAttribute('data-lb-tab'), true);
    });
  });
}

/* Copy-to-clipboard buttons (works on HTTPS, localhost, and file:// fallback) */
const copyText = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
};

for (const btn of document.querySelectorAll('[data-lb-copy], [data-lb-copy-active]')) {
  let timer = null;
  btn.addEventListener('click', async () => {
    let value = btn.getAttribute('data-lb-copy') || '';
    if (btn.hasAttribute('data-lb-copy-active')) {
      const card = btn.closest('[data-lb-tabs]');
      const activePre = card?.querySelector('[data-lb-panel]:not([hidden]) pre');
      value = activePre?.textContent?.trim() || '';
    }
    if (!value) return;
    const ok = await copyText(value);
    if (!ok) return;
    btn.textContent = 'Copied';
    btn.classList.add('is-copied');
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      btn.textContent = 'Copy';
      btn.classList.remove('is-copied');
    }, 1600);
  });
}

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
    )
      return;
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
    ) return;
    event.preventDefault();
    event.stopPropagation();
    docsSearchTrigger.click();
    docsSearchTrigger.focus({ preventScroll: true });
  });
}

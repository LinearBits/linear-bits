import { readFile } from 'node:fs/promises';

function measurePrimaryContrast(css) {
  const { document, CSSStyleSheet } = globalThis;
  const root = document.documentElement;
  const originalTheme = root.getAttribute('data-theme');
  const dark = root.classList.contains('dark');
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const ids = new Set([...css.matchAll(/:root\[data-theme=['"]([^'"]+)['"]\]/g)].map((m) => m[1]));
  if (!ids.has('mint-saas')) throw new Error('The theme catalog did not load.');
  const button = document.createElement('button');
  button.className = 'lb-btn lb-btn--primary';
  button.style.cssText = 'position:fixed;visibility:hidden;transition:none';
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  function luminance(color) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = ctx.getImageData(0, 0, 1, 1).data;
    if (alpha !== 255) throw new Error('Expected an opaque primary control color, got ' + color);
    const linear = [red, green, blue].map((channel) => {
      const v = channel / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }
  const failures = [];
  const sheets = [...document.adoptedStyleSheets];
  document.adoptedStyleSheets = [...sheets, sheet];
  document.querySelector('.lb-landing').append(button);
  try {
    for (const id of ids) {
      root.setAttribute('data-theme', id);
      for (const mode of ['light', 'dark']) {
        root.classList.toggle('dark', mode === 'dark');
        for (const state of ['idle', 'hover']) {
          button.style.backgroundColor = state === 'hover' ? 'var(--primary-solid-hover)' : '';
          const style = globalThis.getComputedStyle(button);
          const fg = luminance(style.color);
          const bg = luminance(style.backgroundColor);
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) failures.push([id, mode, state, ratio.toFixed(2)].join(' '));
        }
      }
    }
  } finally {
    button.remove();
    document.adoptedStyleSheets = sheets;
    root.classList.toggle('dark', dark);
    if (originalTheme === null) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', originalTheme);
  }
  return { count: ids.size, failures };
}

export async function checkPrimaryContrast(browser) {
  const css = await readFile(
    new globalThis.URL(
      '../../../packages/design/src/components/theme-presets.css',
      import.meta.url,
    ),
    'utf8',
  );
  const result = await browser.evaluate(`(${measurePrimaryContrast})(${JSON.stringify(css)})`);
  if (result.failures.length) {
    throw new Error('Primary contrast below 4.5:1 in ' + result.failures.join(', '));
  }
  globalThis.console.log(
    `Primary action contrast passed for ${result.count} light and dark presets.`,
  );
}

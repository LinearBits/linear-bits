// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const themePath = fileURLToPath(new URL('./tailwind-theme.css', import.meta.url));

/** Every `--color-<name>` the shared theme declares, with the token it points at. */
function themeColours(): [name: string, value: string][] {
  const css = readFileSync(themePath, 'utf8');
  return [...css.matchAll(/^\s*--color-([a-z0-9-]+):\s*(.+);$/gm)].map((m) => [m[1]!, m[2]!]);
}

/** Compiles exactly `candidates` against the app's Tailwind setup. */
async function compile(candidates: string[]): Promise<string> {
  const input = [
    "@import 'tailwindcss/theme.css' theme(inline reference);",
    `@import '${themePath}';`,
    "@import 'tailwindcss/utilities.css' source(none);",
    `@source inline(${JSON.stringify(candidates.join(' '))});`,
  ].join('\n');
  const result = await postcss([tailwind()]).process(input, { from: themePath });
  return result.css;
}

/** The declarations of the rule for one class, whitespace-collapsed. */
function ruleFor(css: string, className: string): string {
  const selector = `.${className.replace(/[/.]/g, (ch) => `\\${ch}`)} {`;
  const start = css.indexOf(selector);
  if (start === -1) return '';
  let depth = 0;
  for (let i = start + selector.length - 1; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') depth -= 1;
    if (depth === 0) return css.slice(start, i + 1).replace(/\s+/g, ' ');
  }
  return '';
}

describe('Tailwind theme', () => {
  it('scans the shared UI sources used by this build', () => {
    const sheet = new URL('./app-utilities.css', import.meta.url);
    const sources = [...readFileSync(sheet, 'utf8').matchAll(/@source '([^']+)';/g)].map(
      ([, source]) => new URL(source!, sheet),
    );
    for (const name of ['design', 'sdk', 'shared', 'shell-kit', 'realtime']) {
      const declared = sources.filter(
        ({ pathname }) =>
          pathname.endsWith(`/packages/${name}/src`) ||
          pathname.endsWith(`/@linearbits/${name}/dist`),
      );
      expect(
        declared.some((path) => existsSync(path)),
        name,
      ).toBe(true);
    }
  });

  it('keeps shared controls independent of landing stylesheet load order', async () => {
    const landing = readFileSync(new URL('./landing-chrome.css', import.meta.url), 'utf8');
    expect(landing).not.toMatch(/\.(?:ui-button|shared-input|design-empty-state)\b/);
    const css = await compile(['raised-control-surface', 'shadow-floating-panel', 'text-sm']);
    expect(ruleFor(css, 'raised-control-surface')).toContain('var(--button-shadow-default)');
    expect(ruleFor(css, 'shadow-floating-panel')).toContain('var(--shadow-floating');
    expect(ruleFor(css, 'text-sm')).toContain('font-size: 0.8125rem');
  });

  it('resolves floating panel colours before the studio theme is loaded', () => {
    const boot = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    for (const token of ['panel', 'surface-glass']) {
      expect(boot).toContain(`--${token}: var(--surface);`);
    }
    expect(boot).toContain('--panel2: var(--surface-2);');
    expect(boot).toContain('--radius-lg:');
    expect(boot).toContain('--font-mono: var(--mono);');
  });

  it('emits the panel, menu and notification colours used by the shell and suites', async () => {
    const tokens = {
      'bg-surface': 'surface',
      'bg-surface2': 'surface-2',
      'bg-surface-2': 'surface-2',
      'bg-surface-raised': 'surface-2',
      'bg-panel': 'surface',
      'border-line': 'border',
      'text-danger': 'bad-text',
      'bg-danger': 'bad',
      'text-ink-soft': 'text-3',
    };
    const css = await compile(Object.keys(tokens));
    for (const [className, token] of Object.entries(tokens)) {
      expect(ruleFor(css, className), className).toContain(`var(--${token})`);
    }
  });

  it('separates readable status labels from solid fills and their foregrounds', async () => {
    for (const tone of ['accent', 'good', 'warn', 'bad']) {
      const ink = tone === 'accent' ? 'accent-contrast' : `${tone}-foreground`;
      const css = await compile([`text-${tone}`, `text-${ink}`, `bg-${tone}`]);
      expect(ruleFor(css, `text-${tone}`)).toContain(`color: var(--${tone}-text);`);
      expect(ruleFor(css, `bg-${tone}`)).toContain(`background-color: var(--${tone});`);
      expect(ruleFor(css, `text-${ink}`)).toContain(`color: var(--${tone}-contrast);`);
    }
  });

  it('compiles every theme colour to its token, with no Tailwind variable in between', async () => {
    const colours = themeColours();
    expect(colours.length).toBeGreaterThan(30);
    const css = await compile(colours.map(([name]) => `bg-${name}`));
    for (const [name, value] of colours) {
      expect(ruleFor(css, `bg-${name}`), name).toContain(`background-color: ${value};`);
    }
    expect(css).not.toMatch(/var\(--color-/);
    expect(css).not.toContain(':root');
  });

  it('turns an opacity modifier on any theme colour into a real tint', async () => {
    const colours = themeColours();
    const css = await compile(colours.map(([name]) => `bg-${name}/12`));
    for (const [name, value] of colours) {
      expect(ruleFor(css, `bg-${name}/12`), name).toContain(
        `color-mix(in oklab, ${value} 12%, transparent)`,
      );
    }
  });

  it('keeps the v3 sizes that v4 renamed', async () => {
    const css = await compile(['shadow-sm', 'rounded-sm', 'blur-sm', 'ring', 'p-4']);
    expect(ruleFor(css, 'shadow-sm')).toContain('0 1px 2px 0');
    expect(ruleFor(css, 'rounded-sm')).toContain('border-radius: 0.125rem;');
    expect(ruleFor(css, 'blur-sm')).toContain('blur(4px)');
    expect(ruleFor(css, 'ring')).toContain('calc(3px + var(--tw-ring-offset-width))');
    expect(ruleFor(css, 'p-4')).toContain('padding: calc(0.25rem * 4);');
  });

  it('compiles Supabase surface, border, brand-scale, and typography utilities', async () => {
    const css = await compile([
      'bg-studio',
      'bg-dash-sidebar',
      'bg-field',
      'bg-control',
      'bg-primary-solid',
      'border-border-default',
      'border-border-control',
      'border-border-brand',
      'text-foreground-light',
      'heading-title',
      'heading-section',
      'heading-meta',
    ]);
    expect(ruleFor(css, 'bg-studio')).toContain('var(--studio)');
    expect(ruleFor(css, 'bg-field')).toContain('var(--field)');
    expect(ruleFor(css, 'bg-control')).toContain('var(--control)');
    expect(ruleFor(css, 'bg-primary-solid')).toContain('var(--primary-solid)');
    expect(ruleFor(css, 'border-border-default')).toContain('var(--border-default)');
    expect(ruleFor(css, 'text-foreground-light')).toContain('var(--foreground-light)');
    expect(ruleFor(css, 'heading-title')).toContain('font-size: 1.5rem');
    expect(ruleFor(css, 'heading-meta')).toContain('text-transform: uppercase');
  });

  it('compiles shadow-theme-xs and class-based dark variant via &:where(.dark, .dark *)', async () => {
    const css = await compile(['shadow-theme-xs', 'dark:bg-surface']);
    expect(ruleFor(css, 'shadow-theme-xs')).toContain('var(--shadow-xs, var(--shadow-sm))');
    expect(css).toContain(':where(.dark, .dark *)');
    expect(css).not.toContain('prefers-color-scheme: dark');
  });
});

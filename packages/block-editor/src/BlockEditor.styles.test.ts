// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const editorCss = readFileSync(
  fileURLToPath(new URL('./BlockEditor.css', import.meta.url)),
  'utf8',
);

const pluginSources = import.meta.glob<string>(['./plugins/**/*.tsx', '!./plugins/**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The stylesheet's rules as selector lists and bodies (it has no at-rules). */
const rules = editorCss
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('}')
  .map((chunk) => chunk.split('{'))
  .filter((parts) => parts.length === 2)
  .map(([selector, body]) => ({
    selectors: selector!.split(',').map((s) => s.trim()),
    body: body!,
  }));

describe('block editor stylesheet', () => {
  it('hides only the side controls until hover, never a plugin’s own opacity-0 parts', () => {
    // File inputs are opacity-0 overlays: a generic rule painted the native
    // control on hover and made it unclickable otherwise.
    expect(editorCss).not.toMatch(/\.opacity-0\b/);
    expect(editorCss).toMatch(/\.block-side-controls:focus-within/);
  });

  it('removes the focus outline only from editable text, and rings every other control', () => {
    const stripped = rules.filter((rule) => /outline:\s*none/.test(rule.body));
    for (const rule of stripped) {
      for (const selector of rule.selectors) expect(selector).toContain('[contenteditable]');
    }
    expect(
      rules.some(
        (rule) =>
          rule.selectors.some((s) => s.includes(':focus-visible:not([contenteditable])')) &&
          /outline:\s*2px solid/.test(rule.body),
      ),
    ).toBe(true);
  });

  it('gives editable blocks a base size a heading’s own text size overrides', () => {
    const sized = rules.filter((rule) => /font-size:\s*15px/.test(rule.body));
    expect(sized).toHaveLength(1);
    expect(sized[0]!.selectors).toEqual([":where(.block-editor-root [id^='editor-block-'])"]);
  });

  it('has no rules for markup it never reaches', () => {
    // The toolbar is portaled outside .block-editor-root, no block sets the
    // active-tint class, and the checkbox is `rounded border-2`.
    const selectors = rules.flatMap((rule) => rule.selectors);
    for (const dead of ['.toolbar-btn', '.fixed.z-', 'bg-blue-50', 'button.rounded-md.border-2']) {
      expect(selectors.filter((s) => s.includes(dead))).toEqual([]);
    }
  });

  it('styles the status bar by its own class, not every .border-t in a block', () => {
    for (const rule of rules) {
      for (const selector of rule.selectors) expect(selector).not.toMatch(/\.border-t\b/);
    }
  });
});

describe('block plugins', () => {
  it('use no utility Tailwind 4 removed', () => {
    expect(Object.keys(pluginSources).length).toBeGreaterThan(5);
    expect(Object.values(pluginSources).every((source) => source.includes('className='))).toBe(
      true,
    );
    // Tailwind 4 generates nothing for these v3 spellings (it has shrink-*, grow-*,
    // `/<alpha>` modifiers, text-ellipsis and box-decoration-* instead).
    const removed =
      /(?<![\w-])-?(?:flex-(?:shrink|grow)(?:-\d+)?|(?:bg|text|border|divide|ring|placeholder)-opacity-\d+|overflow-ellipsis|decoration-(?:slice|clone))(?![\w-])/g;
    const found = Object.entries(pluginSources).flatMap(([file, source]) =>
      [...source.matchAll(removed)].map((match) => `${file}: ${match[0]}`),
    );
    expect(found).toEqual([]);
  });
});

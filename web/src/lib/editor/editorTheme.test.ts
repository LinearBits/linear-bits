// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { EditorView } from '@codemirror/view';
import { buildEditorTheme } from './editorTheme';
import { buildRecallFontTheme, type RecallLineHeight } from './recallEditorTheme';

describe('buildEditorTheme', () => {
  it('returns chrome + syntax extensions for light and dark', () => {
    const light = buildEditorTheme(false);
    const dark = buildEditorTheme(true);
    expect(light.length).toBe(2);
    expect(dark.length).toBe(2);
    expect(light[0]).toBeTruthy();
    expect(light[1]).toBeTruthy();
  });

  it('reuses one theme per palette so remounts do not append stylesheet rules', () => {
    expect(buildEditorTheme(true)).toBe(buildEditorTheme(true));
    expect(buildEditorTheme(false)).toBe(buildEditorTheme(false));
    expect(buildEditorTheme(true)).not.toBe(buildEditorTheme(false));
  });
});

function mountedCss(isDark: boolean): string {
  const view = new EditorView({ extensions: buildEditorTheme(isDark), parent: document.body });
  const sheets = [
    ...Array.from(document.styleSheets),
    ...((document as { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? []),
  ];
  const css = sheets
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText))
    .join('\n');
  view.destroy();
  return css;
}

describe('editor focus ring', () => {
  it('draws a 2px ring in a colour with at least 3:1 contrast, not the selection tint', () => {
    const css = mountedCss(false) + mountedCss(true);
    expect(css).toMatch(/cm-focused[^}]*0 0 0 2px #0066b8/);
    expect(css).toMatch(/cm-focused[^}]*0 0 0 2px #569cd6/);
    expect(css).not.toMatch(/0 0 0 1px #add6ff/);
  });
});

describe('buildRecallFontTheme', () => {
  it('reuses one theme per clamped size and sanitised line height', () => {
    expect(buildRecallFontTheme(13.2, 'normal')).toBe(buildRecallFontTheme(13, 'normal'));
    expect(buildRecallFontTheme(40, 'relaxed')).toBe(buildRecallFontTheme(18, 'relaxed'));
    expect(buildRecallFontTheme(13, 'bogus' as RecallLineHeight)).toBe(
      buildRecallFontTheme(13, 'normal'),
    );
    expect(buildRecallFontTheme(13, 'normal')).not.toBe(buildRecallFontTheme(14, 'normal'));
    expect(buildRecallFontTheme(13, 'normal')).not.toBe(buildRecallFontTheme(13, 'compact'));
  });
});

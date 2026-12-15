import { describe, expect, it } from 'vitest';
import { PANEL_NODE_CHROME, panelNodeChrome } from './panelNodeChrome';

describe('panelNodeChrome', () => {
  it('returns empty defaults for unknown kinds', () => {
    expect(panelNodeChrome('unknown-kind')).toEqual({});
  });

  it('workbench hides both handles and sets min height', () => {
    const chrome = panelNodeChrome('workbench');
    expect(chrome.hideTargetHandle).toBe(true);
    expect(chrome.hideSourceHandle).toBe(true);
    expect(chrome.panelMinClass).toBe('min-h-[480px]');
    expect(chrome.bodyFlex).toBe(true);
    expect(chrome.codeLike).toBeUndefined();
  });

  it('problem hides both handles', () => {
    const chrome = panelNodeChrome('problem');
    expect(chrome.hideTargetHandle).toBe(true);
    expect(chrome.hideSourceHandle).toBe(true);
  });

  it('codeLike kinds include code studio panels', () => {
    for (const kind of ['code', 'scratch', 'build', 'run'] as const) {
      expect(PANEL_NODE_CHROME[kind]?.codeLike).toBe(true);
    }
  });

  it('legacy typing resolves to Run chrome (content-sized for type-along)', () => {
    expect(PANEL_NODE_CHROME.typing).toBeUndefined();
    const chrome = panelNodeChrome('typing');
    expect(chrome.codeLike).toBe(true);
    expect(chrome.contentSized).toBe(true);
  });

  it('legacy build-absorbed kinds resolve to the build (codeLike) chrome', () => {
    for (const kind of ['reassemble', 'recall', 'assemble'] as const) {
      expect(PANEL_NODE_CHROME[kind]).toBeUndefined();
      expect(panelNodeChrome(kind).codeLike).toBe(true);
    }
  });
});

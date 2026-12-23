/** @vitest-environment happy-dom */
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { clampRecallFontSize, RECALL_FONT_DEFAULT } from '@/lib/editor/recallEditorTheme';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { loadEditorPrefs, useEditorPrefs } from './editorPrefs';

describe('editorPrefs', () => {
  afterEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('loads recall editor defaults', () => {
    const prefs = loadEditorPrefs();
    expect(prefs.vim).toBe(false);
    expect(prefs.fontSize).toBe(RECALL_FONT_DEFAULT);
    expect(prefs.lineHeight).toBe('normal');
    expect(prefs.showLineNumbers).toBe(true);
    expect(prefs.highlightChanges).toBe(true);
    expect(prefs.lineStatusGutter).toBe(true);
    expect(prefs.followTyping).toBe(true);
    expect(prefs.syncScroll).toBe(true);
    expect(prefs.recallCompact).toBe(true);
    expect(prefs.strictRecall).toBe(false);
  });

  it('preserves a persisted vim preference over the default', async () => {
    localStorage.setItem(STORAGE_KEYS.EDITOR_PREFS, JSON.stringify({ vim: true }));
    vi.resetModules();
    const fresh = await import('./editorPrefs');
    expect(fresh.loadEditorPrefs().vim).toBe(true);
  });

  it('defaults vim off without writing prefs, even after studying', async () => {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify({ stats: {}, mistakes: [] }));
    vi.resetModules();
    const fresh = await import('./editorPrefs');
    expect(fresh.loadEditorPrefs().vim).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.EDITOR_PREFS)).toBeNull();
  });

  it('applies Free editor choices only to this session', async () => {
    const runtime = createTestRuntime();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(RuntimeProvider, { runtime, children });
    const first = renderHook(() => useEditorPrefs(false), { wrapper });
    act(() => first.result.current[1]({ highlightChanges: false }));
    expect(first.result.current[0].highlightChanges).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.EDITOR_PREFS)).toBeNull();
    first.unmount();
    const second = renderHook(() => useEditorPrefs(false), { wrapper });
    expect(second.result.current[0].highlightChanges).toBe(false);
    second.unmount();
    vi.resetModules();
    const reloaded = await import('./editorPrefs');
    expect(reloaded.loadEditorPrefs().highlightChanges).toBe(true);
  });

  it('clamps recall font size', () => {
    expect(clampRecallFontSize(6)).toBe(10);
    expect(clampRecallFontSize(24)).toBe(18);
    expect(clampRecallFontSize(12.7)).toBe(13);
  });
});

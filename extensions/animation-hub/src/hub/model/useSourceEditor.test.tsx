/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

vi.mock('@linearbits/shared/api', () => ({ apiServerHttpBase: () => 'https://pad.example.test' }));
vi.mock('../api/saveApi', () => ({
  fetchAnimations: vi.fn(),
  loadLocalManifest: vi.fn(),
  fetchAnimationSource: vi.fn(),
  saveAnimationSource: vi.fn(),
  runBuild: vi.fn(),
}));
vi.mock('./draftStore', () => ({
  clearDraft: vi.fn(),
  flushQueuedDrafts: vi.fn(),
  loadDraft: vi.fn(() => null),
  queueDraftSave: vi.fn(),
}));

import { fetchAnimationSource, runBuild, saveAnimationSource } from '../api/saveApi';
import { useSourceEditor } from './useSourceEditor';

afterEach(cleanup);

describe('useSourceEditor', () => {
  it('never shows another animation buffer when returning to one whose source failed', async () => {
    vi.mocked(fetchAnimationSource).mockImplementation(async (_url, id) => {
      if (id === 'a') throw new Error('500 Internal Server Error');
      return { meta: null, source: `source:${id}`, path: `${id}.ts`, revision: '1' };
    });
    const renders: { selectedId: string | null; source: string }[] = [];
    const options = {
      editorActive: true,
      animations: [],
      pushLog: vi.fn(),
      reload: vi.fn(async () => {}),
      setServerStatus: vi.fn(),
      onSaved: vi.fn(),
    };
    const { result, rerender } = renderHook(
      ({ selectedId }: { selectedId: string | null }) => {
        const editor = useSourceEditor({ ...options, selectedId });
        renders.push({ selectedId, source: editor.source });
        return editor;
      },
      { initialProps: { selectedId: 'b' as string | null } },
    );
    await waitFor(() => expect(result.current.source).toBe('source:b'));

    await act(async () => rerender({ selectedId: 'a' }));
    await waitFor(() => expect(result.current.sourceReadOnly).toBe(true));

    await act(async () => rerender({ selectedId: 'b' }));
    expect(result.current.source).toBe('source:b');

    renders.length = 0;
    await act(async () => rerender({ selectedId: 'a' }));
    await waitFor(() => expect(result.current.sourceReadOnly).toBe(true));
    expect(renders.filter((r) => r.selectedId === 'a' && r.source === 'source:b')).toEqual([]);
    expect(result.current.source).toMatch(/^\/\/ Authoring is off/);
  });

  it('prevents concurrent saves invoked in the same tick', async () => {
    vi.mocked(fetchAnimationSource).mockResolvedValue({
      meta: null,
      source: 'v0',
      path: 'a.ts',
      revision: 'rev-0',
    });
    let resolveSave!: (value: { ok: true; path: string; revision: string }) => void;
    vi.mocked(saveAnimationSource).mockReset().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    vi.mocked(runBuild).mockResolvedValue({ ok: true, target: 'manifest', output: '' });

    const options = {
      selectedId: 'a' as string | null,
      editorActive: true,
      animations: [],
      pushLog: vi.fn(),
      reload: vi.fn(async () => {}),
      setServerStatus: vi.fn(),
      onSaved: vi.fn(),
    };
    const { result } = renderHook(() => useSourceEditor(options));
    await waitFor(() => expect(result.current.source).toBe('v0'));

    act(() => result.current.setSource('v1'));
    expect(result.current.dirty).toBe(true);

    let p1!: Promise<void>;
    let p2!: Promise<void>;
    act(() => {
      p1 = result.current.save();
      p2 = result.current.save();
    });

    expect(saveAnimationSource).toHaveBeenCalledTimes(1);
    expect(result.current.saving).toBe(true);

    await act(async () => {
      resolveSave({ ok: true, path: 'a.ts', revision: 'rev-1' });
      await Promise.all([p1, p2]);
    });
    expect(result.current.saving).toBe(false);
  });

  it('does not clobber a second save state when the first save catalog refresh finishes', async () => {
    vi.mocked(fetchAnimationSource).mockResolvedValue({
      meta: null,
      source: 'v0',
      path: 'a.ts',
      revision: 'rev-0',
    });
    let resolveSecondSave!: (value: { ok: true; path: string; revision: string }) => void;
    let resolveFirstBuild!: (value: { ok: boolean; target: 'manifest'; output: string }) => void;
    vi.mocked(saveAnimationSource)
      .mockReset()
      .mockResolvedValueOnce({ ok: true, path: 'a.ts', revision: 'rev-1' })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecondSave = resolve;
          }),
      );
    vi.mocked(runBuild)
      .mockReset()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstBuild = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, target: 'manifest', output: '' });

    const options = {
      selectedId: 'a' as string | null,
      editorActive: true,
      animations: [],
      pushLog: vi.fn(),
      reload: vi.fn(async () => {}),
      setServerStatus: vi.fn(),
      onSaved: vi.fn(),
    };
    const { result } = renderHook(() => useSourceEditor(options));
    await waitFor(() => expect(result.current.source).toBe('v0'));

    act(() => result.current.setSource('v1'));
    let firstSave!: Promise<void>;
    act(() => {
      firstSave = result.current.save();
    });
    // Wait until first save finishes writing to disk and enters runBuild.
    await waitFor(() => expect(runBuild).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.saving).toBe(false));

    // Start second save while first save's runBuild is still pending.
    act(() => result.current.setSource('v2'));
    let secondSave!: Promise<void>;
    act(() => {
      secondSave = result.current.save();
    });
    expect(saveAnimationSource).toHaveBeenCalledTimes(2);
    expect(result.current.saving).toBe(true);

    // Finish first save's post-save build; second save must still report saving === true.
    await act(async () => {
      resolveFirstBuild({ ok: true, target: 'manifest', output: '' });
      await firstSave;
    });
    expect(result.current.saving).toBe(true);

    // Now finish second save cleanly.
    await act(async () => {
      resolveSecondSave({ ok: true, path: 'a.ts', revision: 'rev-2' });
      await secondSave;
    });
    expect(result.current.saving).toBe(false);
  });
});

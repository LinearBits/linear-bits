/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { DEFAULT_STUDIO_VIEW, parseStudioView, useStudioView } from './studioView';

const STUDIO_VIEW_KEY = STORAGE_KEYS.ROOMS_STUDIO_VIEW;

afterEach(() => window.localStorage.clear());

it('falls back per field so one stale value keeps the rest', () => {
  expect(parseStudioView(null)).toEqual(DEFAULT_STUDIO_VIEW);
  expect(parseStudioView(['spacious'])).toEqual(DEFAULT_STUDIO_VIEW);
  expect(
    parseStudioView({
      density: 'huge',
      guideLayout: 'column',
      showIndex: 'no',
      showStageMap: false,
    }),
  ).toEqual({ ...DEFAULT_STUDIO_VIEW, guideLayout: 'column', showStageMap: false });
});

it('remembers view changes in this browser and resets to the defaults', () => {
  const first = renderHook(() => useStudioView());
  expect(window.localStorage.getItem(STUDIO_VIEW_KEY)).toBeNull();

  act(() => first.result.current.update({ density: 'spacious', showIndex: false }));
  expect(JSON.parse(window.localStorage.getItem(STUDIO_VIEW_KEY)!)).toMatchObject({
    density: 'spacious',
    showIndex: false,
  });
  first.unmount();

  const second = renderHook(() => useStudioView());
  expect(second.result.current.view).toMatchObject({ density: 'spacious', showIndex: false });
  act(() => second.result.current.reset());
  expect(second.result.current.view).toEqual(DEFAULT_STUDIO_VIEW);
  expect(JSON.parse(window.localStorage.getItem(STUDIO_VIEW_KEY)!)).toEqual(DEFAULT_STUDIO_VIEW);
});

it('keeps the view under the key earlier builds wrote, so remembered views survive', () => {
  expect(STUDIO_VIEW_KEY).toBe('linear-pad:rooms-studio-view');
  window.localStorage.setItem(
    'linear-pad:rooms-studio-view',
    JSON.stringify({ density: 'compact', guideLayout: 'column' }),
  );
  const { result } = renderHook(() => useStudioView());
  expect(result.current.view).toMatchObject({ density: 'compact', guideLayout: 'column' });
});

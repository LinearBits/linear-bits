/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';

const mocks = vi.hoisted(() => ({
  invalidate: vi.fn(),
  copy: vi.fn(async () => undefined),
}));

vi.mock('@/store/study/runRecallAttempt', () => ({
  invalidateRunRecallAttempt: mocks.invalidate,
}));

vi.mock('../shared/codeVariants', () => ({
  codeVariantIdentity: () => 'go:hash-map',
  useProblemCodeVariants: () => ({
    variants: [{ lang: 'go', file: 'hash-map.go', text: 'func twoSum() { returnAnswer() }' }],
    problem: null,
    resolved: true,
    unreachable: false,
    retry: () => {},
    selectionKey: 'account-a:pro',
    selectionReady: true,
  }),
  useCodeVariantSelection: () => ({ active: 0, setActive: vi.fn() }),
  LangTabs: () => <div data-testid="language-tabs" />,
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

vi.mock('@/surfaces/learning/learn/studio/studioStageNav', () => ({ requestStudioStage: vi.fn() }));

import { CopyPanelBody } from './CopyPanelBody';

const item = { id: 'two-sum', title: 'Two Sum', kind: 'problem', tags: [] } as unknown as Item;

describe('CopyPanelBody recall eligibility', () => {
  beforeEach(() => {
    mocks.invalidate.mockReset();
    mocks.copy.mockClear();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: mocks.copy },
    });
  });

  it('invalidates the exact item+variant when its answer is rendered or copied', async () => {
    render(
      <CanvasStaticProvider value={{ item, plugin: { meta: { id: item.id } } } as never}>
        <CopyPanelBody />
      </CanvasStaticProvider>,
    );

    expect(mocks.invalidate).toHaveBeenCalledWith('two-sum', 'go:hash-map', 'copy-panel');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(mocks.invalidate).toHaveBeenCalledTimes(2);
    expect(mocks.copy).toHaveBeenCalledWith('func twoSum() { returnAnswer() }');
  });
});

describe('CopyPanelBody copy feedback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: mocks.copy },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a second copy is not cut short by the first copy's revert", async () => {
    render(
      <CanvasStaticProvider value={{ item, plugin: { meta: { id: item.id } } } as never}>
        <CopyPanelBody />
      </CanvasStaticProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(1000);
      fireEvent.click(screen.getByRole('button', { name: 'Copied' }));
    });
    // The first copy's 1.5s deadline passes; the second copy's has not.
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });
});

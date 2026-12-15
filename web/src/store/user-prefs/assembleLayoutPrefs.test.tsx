/**
 * @vitest-environment happy-dom
 */
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSEMBLE_BLOCKS_DEFAULT,
  ASSEMBLE_BLOCKS_MAX,
  ASSEMBLE_BLOCKS_MIN,
} from '@/lib/editor/resizeSplit';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { PersonalizationScopeProvider } from './personalizationScope';
import { clampAssembleLayoutPrefs, useAssembleLayoutPrefs } from './assembleLayoutPrefs';

function PrefsProbe({
  onReady,
}: {
  onReady: (api: ReturnType<typeof useAssembleLayoutPrefs>) => void;
}) {
  onReady(useAssembleLayoutPrefs());
  return null;
}

describe('assembleLayoutPrefs', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.ASSEMBLE_LAYOUT);
    let reset: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    render(
      <PrefsProbe
        onReady={(api) => {
          reset = api;
        }}
      />,
    );
    act(() => {
      reset?.[1]({ blocksPct: ASSEMBLE_BLOCKS_DEFAULT });
    });
  });

  it('clamps blocksPct into assemble bounds', () => {
    expect(clampAssembleLayoutPrefs({ blocksPct: ASSEMBLE_BLOCKS_MIN - 10 }).blocksPct).toBe(
      ASSEMBLE_BLOCKS_MIN,
    );
    expect(clampAssembleLayoutPrefs({ blocksPct: ASSEMBLE_BLOCKS_MAX + 10 }).blocksPct).toBe(
      ASSEMBLE_BLOCKS_MAX,
    );
    expect(clampAssembleLayoutPrefs({ blocksPct: ASSEMBLE_BLOCKS_DEFAULT }).blocksPct).toBe(
      ASSEMBLE_BLOCKS_DEFAULT,
    );
  });

  it('falls back to default for invalid blocksPct', () => {
    expect(clampAssembleLayoutPrefs({}).blocksPct).toBe(ASSEMBLE_BLOCKS_DEFAULT);
    expect(clampAssembleLayoutPrefs({ blocksPct: Number.NaN }).blocksPct).toBe(
      ASSEMBLE_BLOCKS_DEFAULT,
    );
  });

  it('persists blocksPct to localStorage', () => {
    let api: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    render(
      <PrefsProbe
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    act(() => {
      api![1]({ blocksPct: 55 });
    });

    const raw = localStorage.getItem(STORAGE_KEYS.ASSEMBLE_LAYOUT);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).blocksPct).toBe(55);
    expect(api![0].blocksPct).toBe(55);
  });

  it('keeps a free layout choice temporary and restores the saved choice for Pro', () => {
    let api: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    const probe = () => (
      <PrefsProbe
        onReady={(next) => {
          api = next;
        }}
      />
    );
    const { rerender } = render(
      <PersonalizationScopeProvider enabled={false}>{probe()}</PersonalizationScopeProvider>,
    );
    act(() => api![1]({ blocksPct: 55 }));
    expect(api![0].blocksPct).toBe(55);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.ASSEMBLE_LAYOUT)!).blocksPct).toBe(
      ASSEMBLE_BLOCKS_DEFAULT,
    );

    rerender(<PersonalizationScopeProvider enabled>{probe()}</PersonalizationScopeProvider>);
    expect(api![0].blocksPct).toBe(ASSEMBLE_BLOCKS_DEFAULT);
  });

  it('clamps persisted out-of-range values on write', () => {
    let api: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    render(
      <PrefsProbe
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    act(() => {
      api![1]({ blocksPct: 99 });
    });

    expect(api![0].blocksPct).toBe(ASSEMBLE_BLOCKS_MAX);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.ASSEMBLE_LAYOUT)!).blocksPct).toBe(
      ASSEMBLE_BLOCKS_MAX,
    );
  });
});

// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';

const mocks = vi.hoisted(() => ({
  captureExposure: vi.fn(),
  peek: vi.fn(),
  remember: vi.fn(),
  resolve: vi.fn(),
}));
vi.mock('./posthogClient', () => ({
  captureExperimentExposure: mocks.captureExposure,
  EXPERIMENT_VARIANTS: { 'dashboard-primary-cta-copy': ['control', 'focused'] },
  getExperimentContextVersion: () => 0,
  peekExperimentVariant: mocks.peek,
  rememberExperimentVariant: mocks.remember,
  resolveExperimentVariant: mocks.resolve,
  subscribeExperimentContext: () => () => undefined,
}));

import { useExperimentAssignment, useExperimentVariant } from './useExperimentVariant';

describe('useExperimentVariant', () => {
  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    resetConsentForTests();
    mocks.captureExposure.mockReset();
    mocks.peek.mockReset();
    mocks.remember.mockReset();
    mocks.resolve.mockReset();
    mocks.peek.mockReturnValue(null);
    mocks.resolve.mockResolvedValue({ assigned: true, variant: 'focused' });
  });

  it('evaluates only an eligible, consented render and returns to control on withdrawal', async () => {
    const { result } = renderHook(() => useExperimentVariant('dashboard-primary-cta-copy', true));
    expect(result.current).toBe('control');
    expect(mocks.resolve).not.toHaveBeenCalled();

    act(() => setConsent(true));
    await waitFor(() => expect(mocks.resolve).toHaveBeenCalledTimes(1));
    // A newly assigned treatment is remembered, not swapped onto this view.
    expect(result.current).toBe('control');
    expect(mocks.remember).toHaveBeenCalledWith('dashboard-primary-cta-copy', 'focused');
    expect(mocks.captureExposure).not.toHaveBeenCalled();

    act(() => setConsent(false));
    expect(result.current).toBe('control');
  });

  it('does not expose an ineligible CTA', () => {
    setConsent(true);
    const { result } = renderHook(() => useExperimentVariant('dashboard-primary-cta-copy', false));
    expect(result.current).toBe('control');
    expect(mocks.resolve).not.toHaveBeenCalled();
    expect(mocks.captureExposure).not.toHaveBeenCalled();
  });

  it('reports an ineligible render as settled on control at once', () => {
    setConsent(true);
    const { result } = renderHook(() =>
      useExperimentAssignment('dashboard-primary-cta-copy', false),
    );
    expect(result.current).toEqual({ variant: 'control', settled: true });
  });

  it('paints immediately and stays settled while the flag is in flight', () => {
    setConsent(true);
    mocks.resolve.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() =>
      useExperimentAssignment('dashboard-primary-cta-copy', true),
    );
    expect(result.current).toEqual({ variant: 'control', settled: true });
  });

  it('paints a remembered arm on the first eligible frame', () => {
    setConsent(true);
    mocks.peek.mockReturnValue('focused');
    mocks.resolve.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() =>
      useExperimentAssignment('dashboard-primary-cta-copy', true),
    );
    expect(result.current).toEqual({ variant: 'focused', settled: true });
    expect(mocks.captureExposure).toHaveBeenCalledWith('dashboard-primary-cta-copy', 'focused');
  });

  it('adopts an assigned control so exposure matches the painted words', async () => {
    setConsent(true);
    mocks.resolve.mockResolvedValue({ assigned: true, variant: 'control' });
    const { result } = renderHook(() => useExperimentVariant('dashboard-primary-cta-copy', true));

    await waitFor(() => expect(mocks.captureExposure).toHaveBeenCalledTimes(1));
    expect(result.current).toBe('control');
    expect(mocks.remember).toHaveBeenCalledWith('dashboard-primary-cta-copy', 'control');
    expect(mocks.captureExposure).toHaveBeenCalledWith('dashboard-primary-cta-copy', 'control');
  });

  it('keeps a control fallback out of experiment exposure', async () => {
    setConsent(true);
    mocks.resolve.mockResolvedValue({ assigned: false, variant: 'control' });
    const { result } = renderHook(() => useExperimentVariant('dashboard-primary-cta-copy', true));

    await waitFor(() => expect(mocks.resolve).toHaveBeenCalledTimes(1));
    expect(result.current).toBe('control');
    expect(mocks.remember).not.toHaveBeenCalled();
    expect(mocks.captureExposure).not.toHaveBeenCalled();
  });
});

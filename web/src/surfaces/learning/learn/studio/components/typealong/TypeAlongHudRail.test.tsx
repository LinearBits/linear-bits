/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const patchPrefs = vi.hoisted(() => vi.fn());
const totalsOverride = vi.hoisted(() => ({
  value: null as { done: number; total: number } | null,
}));

vi.mock('@linearbits/typealong/typeAlongUnitProgress', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@linearbits/typealong/typeAlongUnitProgress')>();
  return {
    ...actual,
    runProgressTotals: (session: Parameters<typeof actual.runProgressTotals>[0]) =>
      totalsOverride.value ?? actual.runProgressTotals(session),
  };
});
const prefsState = vi.hoisted(() => ({
  hudRailExpanded: false,
  calmHud: 'off' as const,
  liveGraph: false,
  confidenceRibbon: false,
  consistency: false,
  pbProjection: false,
  zen: false,
  blind: false,
  sectionNotes: true,
  lineNumbers: false,
}));

vi.mock('@/store/typealong/typeAlongSession', () => ({
  patchPrefs,
  useTypeAlongPrefs: () => prefsState,
  useTypeAlongSession: () => ({
    state: {
      source: 'ab\n',
      cursor: 1,
      commentMask: undefined,
      strokes: 1,
      mistakes: 0,
      jumped: 0,
      mistakeIndex: {},
      combo: 0,
    },
    summary: null,
    runAcc: { startedAt: null, strokes: 0, mistakes: 0, typedChars: 0, resets: 0, intervals: [] },
    endedAt: null,
    units: ['ab\n'],
    unitIndex: 0,
    inputs: { lang: 'go', itemId: 'two-sum', langIdx: 0 },
    peek: false,
    statsVersion: 0,
  }),
  useTypeAlongSessionSelector: (_id: string, select: (session: unknown) => unknown) =>
    select({ peek: false, inputs: {}, state: {} }),
  restartSession: vi.fn(),
  setPeek: vi.fn(),
  getSession: vi.fn(),
  now: () => 0,
  wpmOf: () => 0,
  consistencyPct: () => null,
}));

vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({ allowed: true, planName: 'Pro', requestAccess: () => true }),
}));

vi.mock('@/store/typealong/typeAlongStats', () => ({
  loadBest: () => null,
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({
    item: { title: 'Two Sum', difficulty: 'easy' },
  }),
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    variants: [{ lang: 'go', text: 'func twoSum() {}\n' }],
  }),
}));

vi.mock('./TypeAlongCustomize', () => ({
  TypeAlongCustomize: () => (
    <button tabIndex={0} type="button" aria-label="Customize">
      cz
    </button>
  ),
}));

vi.mock('./TypeAlongHelp', () => ({
  TypeAlongHelp: () => (
    <button tabIndex={0} type="button" aria-label="Help">
      ?
    </button>
  ),
}));

import { TypeAlongHudRail } from './TypeAlongHudRail';

describe('TypeAlongHudRail', () => {
  beforeEach(() => {
    patchPrefs.mockClear();
    prefsState.hudRailExpanded = false;
    totalsOverride.value = null;
  });

  it('never shows 100% on the ring before the run is complete', () => {
    totalsOverride.value = { done: 199, total: 200 };
    const { container } = render(<TypeAlongHudRail sessionId="s1" />);
    const rail = container.querySelector('.tal-hud-rail') as HTMLElement;
    expect(rail.style.getPropertyValue('--tal-hud-pct')).toBe('99');
    expect(screen.getByLabelText('Progress 99%')).toBeTruthy();
  });

  it('renders a compact header cluster with progress ring and dock', () => {
    const { container } = render(<TypeAlongHudRail sessionId="s1" />);
    const rail = container.querySelector('.tal-hud-rail');
    expect(rail).toBeTruthy();
    expect(rail?.classList.contains('tal-hud-rail--collapsed')).toBe(true);
    expect((rail as HTMLElement).style.getPropertyValue('--tal-hud-pct')).toBe('50');
    expect(container.querySelector('.tal-hud-rail__ring')).toBeTruthy();
    expect(container.querySelector('.tal-hud-rail__dock')).toBeTruthy();
    expect(screen.getByLabelText('Progress 50%')).toBeTruthy();
    expect(screen.getByLabelText('Type-along controls')).toBeTruthy();
    expect(screen.getByLabelText('Restart')).toBeTruthy();
    expect(screen.getByLabelText('Guides')).toBeTruthy();
    expect(screen.getByLabelText('Hide in-code notes')).toBeTruthy();
    expect(screen.getByLabelText('Show line numbers')).toBeTruthy();
    expect(screen.getByLabelText('Show more controls')).toBeTruthy();
    expect(screen.queryByLabelText('Print offline code')).toBeNull();
    expect(screen.queryByLabelText('Type-along stats')).toBeNull();
  });

  it('keeps Guides outside and opens Tools in the more panel', () => {
    render(<TypeAlongHudRail sessionId="s1" />);
    expect(screen.getByLabelText('Guides')).toBeTruthy();
    expect(screen.getByLabelText('Hide in-code notes')).toBeTruthy();
    expect(screen.getByLabelText('Show line numbers')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Show more controls'));
    expect(screen.getByLabelText('More type-along controls')).toBeTruthy();
    expect(screen.getByLabelText('Print offline code')).toBeTruthy();
    expect(screen.getByLabelText('Customize')).toBeTruthy();
    expect(screen.getByLabelText('Help')).toBeTruthy();
  });

  it('keeps the progress ring visible when stats are expanded', () => {
    prefsState.hudRailExpanded = true;
    const { container } = render(<TypeAlongHudRail sessionId="s1" />);
    expect(container.querySelector('.tal-hud-rail--expanded')).toBeTruthy();
    expect(container.querySelector('.tal-hud-rail__ring')).toBeTruthy();
    expect(container.querySelector('.tal-hud-rail__toggle--on')).toBeTruthy();
    expect(screen.queryByLabelText('Type-along stats')).toBeNull();
    expect(screen.getByLabelText('Hide guided typing stats')).toBeTruthy();
  });

  it('toggles expansion via prefs', () => {
    render(<TypeAlongHudRail sessionId="s1" />);
    fireEvent.click(screen.getByLabelText('Show guided typing stats'));
    expect(patchPrefs).toHaveBeenCalledWith({ hudRailExpanded: true });
  });
});

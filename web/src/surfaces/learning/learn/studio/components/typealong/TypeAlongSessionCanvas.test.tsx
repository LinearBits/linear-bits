/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const studioContent = vi.hoisted(() => ({
  reference: 'func twoSum() {}\n',
  code: { lang: 'go', text: 'func twoSum() {}\n' },
  active: 0,
  variants: [
    { lang: 'go', text: 'func twoSum() {}\n' },
    { lang: 'python', text: 'def two_sum():\n    pass\n' },
  ],
  setActive: vi.fn(),
  timeLabel: 'O(n)',
  spaceLabel: 'O(1)',
}));

const patchPrefs = vi.hoisted(() => vi.fn());
const insights = vi.hoisted(() => ({ allowed: true, request: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: 'Pro',
    requestAccess: insights.request,
  }),
}));
const prefsState = vi.hoisted(() => ({
  zen: false,
  guideOpen: true,
  guideWidth: 240,
  commandPalette: false,
  flow: 'continuous' as const,
  hudRailExpanded: false,
}));

vi.mock('../TypeAlongHeaderStats', () => ({
  TypeAlongHeaderStats: ({ className }: { className?: string }) => (
    <div aria-label="Type-along stats" className={className}>
      stats
    </div>
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => studioContent,
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({
    item: { id: 'two-sum', tags: [], difficulty: 'easy' },
  }),
}));

vi.mock('@/store/typealong/typeAlongSession', () => ({
  getSession: () => ({ id: 's1' }),
  ensureSession: vi.fn(),
  disposeSession: vi.fn(),
  patchPrefs,
  useTypeAlongPrefs: () => prefsState,
  useTypeAlongSession: () => ({
    id: 's1',
    state: { cursor: 0, done: false },
  }),
  useTypeAlongSessionSelector: (_id: string, select: (session: unknown) => unknown) =>
    select({ id: 's1', state: { cursor: 0, done: false, source: '' }, peek: false }),
}));

vi.mock('@/store/patterns/echoSession', () => ({
  clearEchoSelection: vi.fn(),
}));

vi.mock('./TypeAlongSurface', () => ({
  TypeAlongSurface: () => <div data-testid="surface">surface</div>,
}));
vi.mock('./TypeAlongGuidePanel', () => ({
  TypeAlongGuidePanel: () => (
    <div className="tal-guide tal-guide--echoes-only" data-testid="guide-panel">
      <section className="tal-guide__echoes">guide</section>
    </div>
  ),
}));
vi.mock('./TypeAlongCodeMenus', () => ({
  TypeAlongCodeMenus: () => null,
}));
vi.mock('./TypeAlongCommandPalette', () => ({
  TypeAlongCommandPalette: () => null,
}));
vi.mock('./TypeAlongConnector', () => ({
  TypeAlongConnector: () => <svg data-testid="connector" aria-hidden />,
}));

import {
  clearTypeAlongProgress,
  isTypeAlongRequired,
  typeAlongProgressSnapshot,
} from '@/store/persistence/typeAlongProgress';
import { TypeAlongSessionCanvas } from './TypeAlongSessionCanvas';

describe('TypeAlongSessionCanvas', () => {
  beforeEach(() => {
    patchPrefs.mockClear();
    insights.allowed = true;
    insights.request.mockClear();
    studioContent.setActive.mockClear();
    studioContent.active = 0;
    prefsState.zen = false;
    prefsState.guideOpen = true;
    prefsState.hudRailExpanded = false;
  });

  it('renders a chrome-less echoes overlay with connector arrow', () => {
    const { container } = render(<TypeAlongSessionCanvas sessionId="s1" />);
    const guide = container.querySelector('.tal-canvas__guide--overlay');
    expect(guide).toBeTruthy();
    expect(guide?.closest('.tal-canvas__code')).toBeTruthy();
    expect(container.querySelector('.tal-canvas__seam')).toBeNull();
    expect(container.querySelector('.tal-canvas__guide-chrome')).toBeNull();
    expect(screen.queryByTestId('flow-toggle')).toBeNull();
    expect(screen.getByTestId('guide-panel')).toBeTruthy();
    expect(screen.getByTestId('connector')).toBeTruthy();
    expect(screen.getByTestId('surface')).toBeTruthy();
    expect(container.querySelector('.tal-canvas__stats')).toBeNull();
  });

  it('keeps typing open but locks code echoes for a Free viewer', () => {
    insights.allowed = false;
    render(<TypeAlongSessionCanvas sessionId="s1" />);
    expect(screen.getByTestId('surface')).toBeTruthy();
    expect(screen.queryByTestId('guide-panel')).toBeNull();
    expect(screen.queryByTestId('connector')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open with Pro' }));
    expect(insights.request).toHaveBeenCalledTimes(1);
  });

  it('floats live stats over the typing surface when the HUD rail is expanded', () => {
    prefsState.hudRailExpanded = true;
    const { container } = render(<TypeAlongSessionCanvas sessionId="s1" />);
    const stats = container.querySelector('.tal-canvas__stats');
    expect(stats).toBeTruthy();
    expect(stats?.closest('.tal-canvas__code')).toBeTruthy();
    expect(screen.getByLabelText('Type-along stats')).toBeTruthy();
    expect(container.querySelector('.tal-canvas__stats-inner')).toBeTruthy();
  });

  it('collapses and reopens the pinned echoes overlay via prefs', () => {
    const { rerender, container } = render(<TypeAlongSessionCanvas sessionId="s1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Collapse echoes' }));
    expect(patchPrefs).toHaveBeenCalledWith({ guideOpen: false });

    prefsState.guideOpen = false;
    rerender(<TypeAlongSessionCanvas sessionId="s1" />);
    expect(container.querySelector('.tal-canvas__guide--overlay')).toBeNull();
    expect(screen.queryByTestId('connector')).toBeNull();

    const show = screen.getByRole('button', { name: 'Show echoes' });
    expect(show.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(show);
    expect(patchPrefs).toHaveBeenCalledWith({ guideOpen: true });
  });

  it('pins the corner lock on Show echoes for a Free viewer and prompts instead of opening', () => {
    insights.allowed = false;
    prefsState.guideOpen = false;
    patchPrefs.mockClear();
    insights.request.mockClear();
    render(<TypeAlongSessionCanvas sessionId="s1" />);
    const show = screen.getByRole('button', { name: 'Show echoes (locked)' });
    expect(show.querySelector('svg.lucide-panel-right-open')).toBeTruthy();
    expect(show.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    fireEvent.click(show);
    expect(insights.request).toHaveBeenCalledTimes(1);
    expect(patchPrefs).not.toHaveBeenCalledWith({ guideOpen: true });
  });

  it('does not mark the problem type-along required just by opening the pane', () => {
    clearTypeAlongProgress();
    render(<TypeAlongSessionCanvas sessionId="s1" />);
    // Viewing the guided walkthrough must not revoke an earned completion.
    expect(isTypeAlongRequired(typeAlongProgressSnapshot(), 'two-sum')).toBe(false);
  });

  it('switches published languages from the in-surface dock', () => {
    render(<TypeAlongSessionCanvas sessionId="s1" />);
    const group = screen.getByRole('group', { name: 'Language' });
    expect(within(group).getByRole('button', { name: 'GO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(group).getByRole('button', { name: 'PY' }));
    expect(studioContent.setActive).toHaveBeenCalledWith(1);
  });

  it('hides the echoes overlay in zen mode', () => {
    prefsState.zen = true;
    prefsState.hudRailExpanded = true;
    const { container } = render(<TypeAlongSessionCanvas sessionId="s1" />);
    expect(container.querySelector('.tal-canvas__guide--overlay')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show echoes' })).toBeNull();
    expect(screen.queryByTestId('connector')).toBeNull();
    expect(container.querySelector('.tal-canvas__stats')).toBeNull();
  });
});

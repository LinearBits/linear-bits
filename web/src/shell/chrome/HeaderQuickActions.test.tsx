/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GraduationCapIcon, LayersIcon } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFocusTimer, startFocusTimer } from '@/store/focusTimer';
import type { NavItem } from '@/lib/chrome/navTypes';
import { HeaderQuickActions } from './HeaderQuickActions';

const nav = vi.hoisted(() => ({
  route: 'course' as string,
  hubPage: 'dashboard' as string,
  problemFocused: false,
  activeItemId: null as string | null,
  openProblem: vi.fn(),
  navigateToAppUrl: vi.fn(),
}));
const state = vi.hoisted(() => ({
  pathname: '/learn/map',
  jobs: true,
  due: 0,
  resume: null as null | {
    item: { title: string };
    lock: { ariaSuffix: string };
    open: () => void;
  },
  blocked: new Set<string>(),
  stats: {} as Record<string, { mastered?: boolean; runPassed?: boolean }>,
}));
const startReview = vi.hoisted(() => vi.fn(async () => {}));
const openSwipe = vi.hoisted(() => vi.fn());

vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => nav }));
vi.mock('@/lib/navigation/useAppLocation', () => ({ useAppPathname: () => state.pathname }));
vi.mock('@/hooks/useJobsAccess', () => ({ useJobsAccess: () => state.jobs }));
vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({
    items: ['two-sum', 'three-sum', 'lru-cache'].map((id) => ({ id, kind: 'problem', title: id })),
  }),
}));
vi.mock('@/store/study', () => ({ useDueCount: () => state.due }));
vi.mock('@/store/persistence/progress', () => ({
  progressSnapshot: () => ({ stats: state.stats }),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useIsPracticeBlocked: () => (id: string) => state.blocked.has(id),
}));
vi.mock('./useContinueItem', () => ({ useContinueItem: () => state.resume }));
vi.mock('./useStartReview', () => ({ useStartReview: () => startReview }));
vi.mock('@/shell/navRegistryContext', () => {
  const item = (id: string, label: string, icon: NavItem['icon'], menu?: NavItem[]): NavItem => ({
    id,
    label,
    icon,
    active: false,
    onSelect: id === 'swipe' ? openSwipe : vi.fn(),
    ...(menu ? { menu } : {}),
  });
  return {
    useNavRegistry: () => ({
      primary: [item('plans', 'Practice', GraduationCapIcon, [item('swipe', 'Swipe', LayersIcon)])],
      sidebar: [],
      groups: [],
    }),
  };
});

const openStartMenu = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'More to start' }));

describe('HeaderQuickActions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    Object.assign(nav, {
      route: 'course',
      hubPage: 'dashboard',
      problemFocused: false,
      activeItemId: null,
    });
    Object.assign(state, {
      pathname: '/learn/map',
      jobs: true,
      due: 0,
      resume: null,
      blocked: new Set(),
      stats: {},
    });
  });
  afterEach(() => {
    resetFocusTimer();
    cleanup();
  });

  it('leads with the problem to resume and keeps due reviews beside it', async () => {
    const open = vi.fn();
    state.resume = { item: { title: 'Two Sum' }, lock: { ariaSuffix: '' }, open };
    state.due = 3;
    render(<HeaderQuickActions mode="learn" signedIn />);

    fireEvent.click(await screen.findByRole('button', { name: 'Resume Two Sum' }));
    expect(open).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Review 3 due cards' }));
    expect(startReview).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /Surprise me/ })).toBeNull();

    await openStartMenu();
    expect(screen.queryByRole('menuitem', { name: /Review/ })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: /Swipe/ }));
    expect(openSwipe).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('leads with reviews when nothing is open, without a second Review button', async () => {
    state.due = 1;
    render(<HeaderQuickActions mode="learn" signedIn />);
    expect(await screen.findAllByRole('button', { name: 'Review 1 due card' })).toHaveLength(1);
  });

  it('shows the timer only while one is set, and resets it from the menu', async () => {
    render(<HeaderQuickActions mode="learn" signedIn={false} />);
    await openStartMenu();
    expect(screen.queryByRole('button', { name: /focus timer/i })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Reset timer' })).toBeNull();

    fireEvent.click(screen.getByRole('menuitem', { name: /45 minutes/ }));
    expect(screen.getByRole('button', { name: 'Pause focus timer' })).toBeTruthy();
    await openStartMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset timer' }));
    expect(screen.queryByRole('button', { name: 'Pause focus timer' })).toBeNull();
  });

  it('surprises with an unsolved, open problem other than the one on screen', async () => {
    Object.assign(nav, { route: 'workspace', problemFocused: true, activeItemId: 'two-sum' });
    state.stats = { 'three-sum': { runPassed: true } };
    render(<HeaderQuickActions mode="learn" signedIn={false} />);
    fireEvent.click(await screen.findByRole('button', { name: /Surprise me/ }));
    expect(nav.openProblem).toHaveBeenCalledWith('lru-cache');
  });

  it('drops the random problem in the library, which has its own', async () => {
    Object.assign(nav, { route: 'workspace', hubPage: 'gallery' });
    render(<HeaderQuickActions mode="learn" signedIn={false} />);
    expect(await screen.findByRole('button', { name: 'Swipe' })).toBeTruthy();
    await openStartMenu();
    expect(screen.queryByRole('menuitem', { name: /Surprise me/ })).toBeNull();
  });

  it('keeps the résumé destination in the sidebar and job tracking in the header', () => {
    state.pathname = '/jobs/search';
    render(<HeaderQuickActions mode="jobs" signedIn />);
    expect(screen.queryByRole('link', { name: 'Résumés' })).toBeNull();
    const track = screen.getByRole('link', { name: 'Track a job' });
    expect(track.getAttribute('href')).toBe('/jobs/pipeline?add=1');
    fireEvent.click(track);
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/jobs/pipeline?add=1');
  });

  it('offers no Jobs links to a viewer who cannot open Jobs', () => {
    state.jobs = false;
    state.pathname = '/jobs';
    render(<HeaderQuickActions mode="jobs" signedIn />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('shows the ERP tour links to guests only', () => {
    state.pathname = '/erp/apps';
    const { rerender } = render(<HeaderQuickActions mode="erp" signedIn={false} />);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/erp/product',
      '/erp/pricing',
    ]);
    rerender(<HeaderQuickActions mode="erp" signedIn />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('keeps idle focus timer hidden outside Learn and shows an active timer chip', () => {
    render(<HeaderQuickActions mode="erp" signedIn />);
    expect(screen.queryByRole('button', { name: /focus/i })).toBeNull();

    act(() => startFocusTimer(25, Date.now() - 1000));
    fireEvent.click(screen.getByRole('button', { name: 'Pause focus timer' }));
    expect(screen.getByRole('button', { name: 'Resume focus timer' })).toBeTruthy();

    act(() => startFocusTimer(45));
    expect(screen.getByText('45:00')).toBeTruthy();
  });
});

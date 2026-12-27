/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { searchClient } from '@/content/search/clientIndex';
import { searchServer } from '@/platform/api/searchApi';
import { trackForCategory } from '@/content/browse';
import {
  initializeLiveCatalog,
  resetLiveCatalogForTests,
  setLiveCatalog,
} from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { getAllCategories } from '@/content/taxonomy';
import type { ServerSearchHit } from '@/lib/search/types';
import type { CanvasInterviewControls } from '@/store/workspace';
import { takeKeepPlansHash } from '@/lib/navigation/plansRoute';
import {
  __resetPendingRecordingGuardForTests,
  setPendingRecordingRisk,
} from '@/lib/navigation/pendingRecordingGuard';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { takeResumeRequest } from '@/store/navigation/resumeHandoff';
import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import { CLIENT_SEARCH_DEBOUNCE_MS, GlobalSearchDialog } from './GlobalSearch';

const openDojoCommand = `Open ${DOJO_HUB_TITLE}`;

async function flushClientSearch() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, CLIENT_SEARCH_DEBOUNCE_MS + 10);
    });
  });
}

function typeIntoSearch(value: string) {
  fireEvent.change(screen.getByRole('combobox', { name: 'Search' }), { target: { value } });
}

async function typeQuery(value: string) {
  typeIntoSearch(value);
  await flushClientSearch();
}

const mocks = vi.hoisted(() => ({
  enterBrowse: vi.fn(),
  enterCourseMap: vi.fn(),
  onClose: vi.fn(),
  openProblem: vi.fn(),
}));

const lockState = vi.hoisted(() => ({
  verdict: { locked: false } as {
    locked: boolean;
    reason?: 'sign-in' | 'plan';
  },
}));

const planLockState = vi.hoisted(() => ({ locked: new Set<string>() }));

vi.mock('@/surfaces/learning/learn/premium/featurePlanLock', () => ({
  useFeaturePlanAccess: (feature: string) => {
    const locked = planLockState.locked.has(feature);
    return { open: !locked, locked, minPlan: 'pro', sessionExpired: false };
  },
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () => lockState.verdict,
}));

/**
 * Flags the operator has switched off for a given case; everything else is on.
 * `settled` mirrors the site config having arrived (or failed) — the real
 * `useFeatureGate` holds a non-empty gate CLOSED until then, so first paint has
 * to be part of the harness or the palette's real first-frame behaviour is
 * untested.
 */
const flagState = vi.hoisted(() => ({ off: new Set<string>(), settled: true }));

/** Pass-through spy: the scorer's call count and inputs are what the memo tests pin. */
vi.mock('@/content/search/clientIndex', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/search/clientIndex')>();
  return { ...actual, searchClient: vi.fn(actual.searchClient) };
});

vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  // Same shape as the real hook: an EMPTY gate is open immediately (nothing to
  // wait for), a non-empty one waits for `settled`. One identity, like the real
  // `useCallback`: a fresh closure per render recomputed every palette memo.
  const gate = (keys: readonly string[]) =>
    keys.length === 0 || (flagState.settled && keys.every((key) => !flagState.off.has(key)));
  return {
    ...actual,
    useFeatureFlag: (key: string) => (key ? !flagState.off.has(key) : true),
    useFeatureGate: () => gate,
  };
});

/**
 * The palette also reads the raw config, because "not settled yet" is not the
 * same answer for every destination: the bundled catalog index gates on `learn`
 * (fail-open) and must paint on the first frame, while a fail-closed
 * destination stays withheld. Driven by the same `flagState` so one case
 * describes one operator state.
 */
vi.mock('@/platform/config/siteConfigContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/siteConfigContext')>();
  const { DEFAULT_SITE_CONFIG } = await import('@/lib/siteConfig');
  const { FEATURE_FLAG_KEYS } = await import('@/lib/featureFlags');
  // Context-stable like the real provider: one value per operator state.
  let memo: { key: string; value: unknown } | null = null;
  return {
    ...actual,
    useSiteConfig: () => {
      const key = `${flagState.settled}|${[...flagState.off].sort().join(',')}`;
      if (memo?.key !== key) {
        memo = {
          key,
          value: {
            config: {
              ...DEFAULT_SITE_CONFIG,
              featureFlags: Object.fromEntries(
                FEATURE_FLAG_KEYS.map((flag) => [flag, !flagState.off.has(flag)]),
              ) as (typeof DEFAULT_SITE_CONFIG)['featureFlags'],
            },
            loading: false,
            settled: flagState.settled,
            error: null,
            fromRemote: flagState.settled,
            configTrusted: true,
            refresh: () => {},
          },
        };
      }
      return memo.value;
    },
  };
});

const authState = vi.hoisted(() => ({ signedIn: false }));

vi.mock('@/shell/auth', () => ({
  useAuth: () => ({
    configured: authState.signedIn,
    isAnonymous: !authState.signedIn,
    profile: authState.signedIn ? { id: 'learner-1' } : null,
  }),
}));

/** What `GET /api/search` returns for the next query. */
const serverState = vi.hoisted(() => ({ hits: [] as ServerSearchHit[] }));

vi.mock('@/platform/api/searchApi', () => ({
  searchServer: vi.fn(() =>
    Promise.resolve({ ok: true as const, status: 200, data: serverState.hits }),
  ),
}));

const jobsAccessState = vi.hoisted(() => ({ allowed: false }));
vi.mock('@/hooks/useJobsAccess', () => ({ useJobsAccess: () => jobsAccessState.allowed }));

const workspaceNav = {
  activeItemId: 'two-sum',
  enterApplyKit: vi.fn(),
  enterJobSearch: vi.fn(),
  enterJobs: vi.fn(),
  enterJobsPipeline: vi.fn(),
  enterJobsPreferences: vi.fn(),
  enterResume: vi.fn(),
  enterBrowse: mocks.enterBrowse,
  enterCanvas: vi.fn(),
  enterCertifications: vi.fn(),
  enterCourseMap: mocks.enterCourseMap,
  enterDojo: vi.fn(),
  enterPlans: vi.fn(),
  enterScratch: vi.fn(),
  enterTech: vi.fn(),
  mode: 'learn' as const,
  navigateToAppUrl: vi.fn(),
  openProblem: mocks.openProblem,
  problemFocused: true,
  setMode: vi.fn(),
};

const workspaceAppearance = {
  contrast: 'standard' as const,
  setContrast: vi.fn(),
  palette: 'default' as const,
  setPalette: vi.fn(),
  theme: 'light' as const,
  setTheme: vi.fn(),
  themePreset: 'default' as const,
};

const workspaceChrome = {
  dir: 'ltr' as const,
  openSettings: vi.fn(),
  setPresent: vi.fn(),
  setSettingsOpen: vi.fn(),
};

const workspaceCanvas = { interview: null as CanvasInterviewControls | null };

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => workspaceNav,
  useWorkspaceAppearance: () => workspaceAppearance,
  useWorkspaceChrome: () => workspaceChrome,
  useWorkspaceCanvasAdd: () => null,
  useWorkspaceCanvasInterview: () => workspaceCanvas.interview,
}));

describe('GlobalSearchDialog', () => {
  beforeEach(() => {
    mocks.enterBrowse.mockClear();
    mocks.enterCourseMap.mockClear();
    mocks.onClose.mockClear();
    mocks.openProblem.mockClear();
    workspaceNav.enterCanvas.mockClear();
    workspaceNav.enterDojo.mockClear();
    workspaceNav.enterPlans.mockClear();
    workspaceNav.enterTech.mockClear();
    workspaceNav.navigateToAppUrl.mockClear();
    __resetPendingRecordingGuardForTests();
    lockState.verdict = { locked: false };
    planLockState.locked.clear();
    flagState.off.clear();
    flagState.settled = true;
    authState.signedIn = false;
    serverState.hits = [];
    vi.mocked(searchServer).mockClear();
    workspaceCanvas.interview = null;
    vi.mocked(searchClient).mockClear();
    // Problem docs index off the live catalog — seed it so problem hits exist.
    setLiveCatalog(staticCatalog, 'static');
    localStorage.clear();
  });

  it('returns keyboard focus to the opener after typing and dismissing search', () => {
    const content = (open: boolean) => (
      <>
        <button tabIndex={0} type="button">
          Open workspace navigation
        </button>
        <GlobalSearchDialog open={open} onClose={mocks.onClose} workspaceExtras={false} />
      </>
    );
    const view = render(content(false));
    const opener = screen.getByRole('button', { name: 'Open workspace navigation' });
    opener.focus();
    view.rerender(content(true));
    const search = screen.getByRole('combobox', { name: 'Search' });
    expect(document.activeElement).toBe(search);
    typeIntoSearch('Two Sum');
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(mocks.onClose).toHaveBeenCalled();
    view.rerender(content(false));
    expect(document.activeElement).toBe(opener);
  });

  it('highlights literal title fragments without splitting the accessible name', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);
    await typeQuery('two');
    const result = screen.getByRole('option', { name: /^Two Sum\b/i });
    expect(result.querySelector('mark')?.textContent).toBe('Two');
    expect(result.tabIndex).toBe(-1);
  });

  it('shows guidance for an unmatched query and accepts a new search', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);
    await typeQuery('zqxwv');
    const results = within(screen.getByRole('listbox', { name: 'Search results' }));
    expect(await results.findByText('No matching results')).toBeTruthy();
    expect(results.getByText('Try a problem name, a topic, or an action.')).toBeTruthy();

    await typeQuery('Two Sum');
    expect(results.getByRole('option', { name: /^Two Sum\b/i })).toBeTruthy();
  });

  it('opens the Micro Coding Go course map from its exact course result', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('Go (Micro)');
    fireEvent.click(screen.getByText('Go (Micro)').closest('button')!);

    expect(mocks.enterCourseMap).toHaveBeenCalledWith('golang-tiny');
    expect(mocks.openProblem).not.toHaveBeenCalled();
    expect(mocks.onClose).toHaveBeenCalledOnce();
  });

  it('opens the saved templates from search', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);
    typeIntoSearch('templates');
    await flushClientSearch();
    fireEvent.click(screen.getByRole('option', { name: /Your templates/ }));
    expect(workspaceChrome.openSettings).toHaveBeenCalledWith('templates');
  });

  it('turns more contrast on from search', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);
    typeIntoSearch('more contrast');
    await flushClientSearch();
    fireEvent.click(screen.getByRole('option', { name: /Enable more contrast/ }));
    expect(workspaceAppearance.setContrast).toHaveBeenCalledWith('more');
  });

  it('runs the hit for what was typed when Enter beats the debounce', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);
    typeIntoSearch('Go (Micro)');
    // Enter inside the 150ms window ran the first stale default row instead.
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Enter' });
    expect(mocks.onClose).not.toHaveBeenCalled();
    await flushClientSearch();
    expect(mocks.enterCourseMap).toHaveBeenCalledWith('golang-tiny');
    expect(mocks.onClose).toHaveBeenCalledOnce();
  });

  it('cancels a queued Enter when search closes before the debounce completes', async () => {
    const props = { onClose: mocks.onClose };
    const view = render(<GlobalSearchDialog open {...props} />);
    expect(screen.getAllByRole('option').length).toBeGreaterThan(0);
    typeIntoSearch('Go (Micro)');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Enter' });
    view.rerender(<GlobalSearchDialog open={false} {...props} />);
    view.rerender(<GlobalSearchDialog open {...props} />);
    await flushClientSearch();

    expect(mocks.onClose).not.toHaveBeenCalled();
    expect(mocks.openProblem).not.toHaveBeenCalled();
    expect(mocks.enterCourseMap).not.toHaveBeenCalled();
    expect((screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement).value).toBe('');
  });

  it('does not execute a queued Enter from a previous account', async () => {
    const props = { open: true, onClose: mocks.onClose, workspaceExtras: false };
    const view = render(<GlobalSearchDialog {...props} audienceKey="learner-1:0" />);
    typeIntoSearch('Go (Micro)');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Enter' });
    view.rerender(<GlobalSearchDialog {...props} audienceKey="learner-2:1" />);
    await flushClientSearch();

    expect(mocks.onClose).not.toHaveBeenCalled();
    expect(mocks.enterCourseMap).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Enter' });
    expect(mocks.enterCourseMap).toHaveBeenCalledExactlyOnceWith('golang-tiny');
  });

  it('does not run client catalog search until the debounce elapses', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    typeIntoSearch('Go (Micro)');
    expect(screen.queryByText('Go (Micro)')).toBeNull();

    await flushClientSearch();
    expect(screen.getByText('Go (Micro)')).toBeTruthy();
  });

  // The scored list reads the box only through the debounced string, so a
  // keystroke inside the quiet window cannot change it — rescoring the whole
  // index there repeated the same work against the same stale query.
  it('does not rescore the index on keystrokes inside the debounce window', async () => {
    const scored = vi.mocked(searchClient);
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('two');
    const settledCalls = scored.mock.calls.length;
    expect(scored.mock.calls.at(-1)?.[0]).toBe('two');

    typeIntoSearch('two s');
    typeIntoSearch('two su');
    expect(scored.mock.calls.length).toBe(settledCalls);

    await flushClientSearch();
    expect(scored.mock.calls.at(-1)?.[0]).toBe('two su');
  });

  // The scorer caches each document's field blob on the document object, so
  // rebuilt command documents never hit that cache.
  it('hands the scorer the same command documents on every recompute', async () => {
    const scored = vi.mocked(searchClient);
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    await typeQuery('dojo');
    await typeQuery('scratch');

    const extras = scored.mock.calls.map(([, options]) => options?.extra);
    expect(extras.length).toBeGreaterThan(1);
    expect(extras[0]?.length).toBeGreaterThan(0);
    for (const extra of extras) expect(extra).toBe(extras[0]);
  });

  it('offers My Scratch as a workspace destination and navigates on pick', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    await typeQuery('scratch');
    fireEvent.click(screen.getByText('Open My Scratch').closest('button')!);

    expect(workspaceNav.enterScratch).toHaveBeenCalledOnce();
    expect(mocks.onClose).toHaveBeenCalledOnce();
  });

  // Dojo and Certifications open from the Interviews menu on My. The palette is
  // the other path to both. Opening the hub takes no arguments — a game id
  // would deep-link past it.
  it('offers Dojo as a workspace destination and navigates on pick', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    await typeQuery('dojo');
    fireEvent.click(screen.getByText(openDojoCommand).closest('button')!);

    expect(workspaceNav.enterDojo).toHaveBeenCalledWith();
    expect(mocks.onClose).toHaveBeenCalledOnce();
  });

  // The duels page is public: only the walled Dojo hub wears the games lock.
  it('locks the Dojo result but not the public duels page when games is plan-held', async () => {
    planLockState.locked.add('games');
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    await typeQuery('dojo');
    const hub = screen.getByText(openDojoCommand).closest('button')!;
    expect(hub.querySelector('[data-pro-lock]')).not.toBeNull();

    await typeQuery('duel');
    const duel = screen.getByText('Dojo Duel').closest('button')!;
    expect(duel.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('offers certifications as a workspace destination and navigates on pick', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    await typeQuery('credential');
    fireEvent.click(screen.getByText('Open Certifications').closest('button')!);

    expect(workspaceNav.enterCertifications).toHaveBeenCalledOnce();
    expect(mocks.onClose).toHaveBeenCalledOnce();
  });

  it('offers Jobs destinations only inside Jobs mode to viewers Jobs is open to', async () => {
    window.history.replaceState(null, '', '/jobs/pipeline');
    jobsAccessState.allowed = false;
    const { unmount } = render(<GlobalSearchDialog open onClose={mocks.onClose} />);
    await typeQuery('job search');
    expect(screen.queryByText('Find tech jobs')).toBeNull();
    unmount();

    jobsAccessState.allowed = true;
    try {
      window.history.replaceState(null, '', '/learn');
      const learnView = render(<GlobalSearchDialog open onClose={mocks.onClose} />);
      await typeQuery('job search');
      expect(screen.queryByText('Find tech jobs')).toBeNull();
      learnView.unmount();

      window.history.replaceState(null, '', '/jobs/pipeline');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);
      await typeQuery('job search');
      fireEvent.click(screen.getByText('Find tech jobs').closest('button')!);
      expect(workspaceNav.enterJobSearch).toHaveBeenCalledOnce();
      expect(mocks.onClose).toHaveBeenCalled();
    } finally {
      jobsAccessState.allowed = false;
      window.history.replaceState(null, '', '/');
    }
  });

  it('opens the category board, not an arbitrary problem inside it', async () => {
    const category = getAllCategories()[0]!;
    const track = trackForCategory(category.id)!;
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery(category.title);
    const option = screen
      .getAllByRole('option')
      .find((node) => node.textContent === `${category.title}category`)!;
    fireEvent.click(option);

    expect(mocks.enterBrowse).toHaveBeenCalledWith(track.id, category.id);
    expect(mocks.openProblem).not.toHaveBeenCalled();
  });

  // Glossary terms only exist as a canvas panel, so a glossary row was a dead
  // end: Enter discarded the term and navigated nowhere.
  it('never offers glossary rows', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('invariant');

    expect(screen.queryByText('Glossary')).toBeNull();
    expect(screen.queryByText('glossary')).toBeNull();
  });

  // The palette's own commands are navigations, but they score as
  // `kind: 'action'` — the kind the per-hit destination check waves through.
  // With no gate where the array is built, "Open Practice" sat in the
  // no-typing list and walked the learner into the "unavailable" screen.
  describe('flag-gated commands', () => {
    it('offers the plans and canvas commands while their routes are enabled', async () => {
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.getByText('Open Practice')).toBeTruthy();
      expect(screen.getByText('Open interview board')).toBeTruthy();

      await typeQuery('plans');
      expect(screen.getByText('Open Practice')).toBeTruthy();
    });

    it('withholds the study-plans command from both lists when plans is off', async () => {
      flagState.off.add('plans');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      // Default no-typing list.
      expect(screen.queryByText('Open Practice')).toBeNull();

      // …and the query that names it.
      await typeQuery('plans');
      expect(screen.queryByText('Open Practice')).toBeNull();
    });

    it('withholds every canvas command when interview_canvas is off', async () => {
      flagState.off.add('interview_canvas');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText('Open interview board')).toBeNull();
      // `mode:visualize` navigates to /interview too, despite reading as a mode.
      expect(screen.queryByText('Mode: Canvas')).toBeNull();

      await typeQuery('canvas');
      expect(screen.queryByText('Open interview board')).toBeNull();
      expect(screen.queryByText('Mode: Canvas')).toBeNull();
    });

    it('keeps commands whose own gate is open when a neighbouring flag is off', () => {
      flagState.off.add('plans');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      // Gated on `learn`, not `plans`…
      expect(screen.getByText('Open My Scratch')).toBeTruthy();
      // …and this one opens a dialog, so it carries no gate at all.
      expect(screen.getByText('Keyboard shortcuts')).toBeTruthy();
    });

    it('withholds My Scratch on its own gate, which is learn', () => {
      flagState.off.add('learn');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText('Open My Scratch')).toBeNull();
      expect(screen.getByText('Keyboard shortcuts')).toBeTruthy();
    });

    it('withholds Dojo on its own gate and leaves certifications standing', async () => {
      flagState.off.add('dojo');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText(openDojoCommand)).toBeNull();
      expect(screen.getByText('Open Certifications')).toBeTruthy();

      await typeQuery('dojo');
      expect(screen.queryByText(openDojoCommand)).toBeNull();
    });

    it('withholds certifications on its own gate and leaves Dojo standing', async () => {
      flagState.off.add('certifications');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText('Open Certifications')).toBeNull();
      expect(screen.getByText(openDojoCommand)).toBeTruthy();

      await typeQuery('credential');
      expect(screen.queryByText('Open Certifications')).toBeNull();
    });

    // /learn/certifications enforces ['learn', 'certifications']; reading only
    // the `certifications` key would advertise the page with Learn switched off.
    it('gates certifications on the whole route, not just the certifications key', () => {
      flagState.off.add('learn');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText('Open Certifications')).toBeNull();
      // Dojo depends on no other flag, so it survives Learn going dark.
      expect(screen.getByText(openDojoCommand)).toBeTruthy();
    });

    // A non-empty gate is CLOSED until the site config settles, so the first
    // frame of the palette must not advertise a route it cannot yet vouch for.
    it('withholds every gated command until the site config settles', () => {
      flagState.settled = false;
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      expect(screen.queryByText('Open Practice')).toBeNull();
      expect(screen.queryByText('Open interview board')).toBeNull();
      // An empty gate has nothing to wait for.
      expect(screen.getByText('Keyboard shortcuts')).toBeTruthy();
    });

    const interviewControls = (): CanvasInterviewControls => ({
      hasSession: false,
      isHost: true,
      sessionActive: false,
      timerRunning: false,
      locked: false,
      start: vi.fn(),
      copyInvite: vi.fn(),
      toggleTimer: vi.fn(),
      resetTimer: vi.fn(),
      toggleLock: vi.fn(),
      end: vi.fn(),
    });

    // `interview:start` is what the kill switch is FOR — it creates a new
    // session. Every other case in this file runs with `canvasInterview: null`,
    // so `buildInterviewCommands` returns [] and the flag on that command was
    // never consulted: deleting it left the suite green.
    it('offers Start interview session while interview is on', async () => {
      workspaceCanvas.interview = interviewControls();
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      await typeQuery('interview session');
      expect(screen.getByText('Start interview session')).toBeTruthy();
    });

    it('withholds Start interview session when interview is off', async () => {
      workspaceCanvas.interview = interviewControls();
      flagState.off.add('interview');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      await typeQuery('interview session');
      expect(screen.queryByText('Start interview session')).toBeNull();
    });

    // Deliberate carve-out: a session that is already live must stay windable
    // down after the flag flips, or a running board is stranded.
    it('keeps the wind-down commands on a live session when interview is off', async () => {
      workspaceCanvas.interview = { ...interviewControls(), hasSession: true };
      flagState.off.add('interview');
      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      await typeQuery('interview');
      expect(screen.getByText('Copy interview invite link')).toBeTruthy();
    });
  });

  // The palette renders whatever the server hands back, and `canvas` is a kind
  // the Go search service really emits (`select 'canvas' … from public.canvases`).
  // It gets its own "Canvases" section and Enter runs `enterCanvas()` — the
  // /interview route, the same gated destination as an `interview` hit.
  describe('server game rows', () => {
    // `game` rows are `public.games`: the separate games app's party and board
    // games. Learn hosts none of them, so the Dojo hub swallowed the id and a
    // pick landed on the hub instead of the game the row named.
    it('does not list games Learn has no page for', async () => {
      serverState.hits = [
        { kind: 'game', id: 'memory', title: 'Memory Match', score: 95 },
        { kind: 'plan', id: 'plan-1', title: 'Memory sprint', score: 90 },
      ];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('memory');
      expect(await screen.findByText('Memory sprint')).toBeTruthy();
      expect(screen.queryByText('Memory Match')).toBeNull();
      expect(workspaceNav.enterDojo).not.toHaveBeenCalled();
    });
  });

  it('recomputes a typed query when the lazy catalog first becomes available', async () => {
    resetLiveCatalogForTests();
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('two sum');
    expect(screen.queryByRole('option', { name: /^Two Sum\b/ })).toBeNull();

    await act(async () => initializeLiveCatalog(staticCatalog));

    expect(screen.getAllByRole('option', { name: /^Two Sum\b/ }).length).toBeGreaterThan(0);
  });

  describe('server hit freshness', () => {
    it('searches the local catalog without issuing unauthorized guest requests', async () => {
      render(<GlobalSearchDialog open onClose={mocks.onClose} audienceKey="guest" />);

      await typeQuery('two sum');

      expect(screen.getAllByRole('option', { name: /^Two Sum\b/ }).length).toBeGreaterThan(0);
      expect(searchServer).not.toHaveBeenCalled();
    });

    it.each([false, true])(
      'opens a server-only hit after Enter (client ready: %s)',
      async (clientReady) => {
        authState.signedIn = true;
        let finishRequest = () => {};
        const response = new Promise<void>((resolve) => {
          finishRequest = resolve;
        });
        vi.mocked(searchServer).mockImplementationOnce(async () => {
          await response;
          return {
            ok: true,
            status: 200,
            data: [{ kind: 'plan', id: 'plan-1', title: 'Vermilion sprint', score: 90 }],
          };
        });
        render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

        typeIntoSearch('vermilion sprint');
        if (clientReady) await flushClientSearch();
        fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Enter' });
        if (!clientReady) await flushClientSearch();
        expect(workspaceNav.enterPlans).not.toHaveBeenCalled();
        await act(async () => finishRequest());

        await waitFor(() => expect(workspaceNav.enterPlans).toHaveBeenCalledOnce());
        expect(takeKeepPlansHash()).toBe(true);
        expect(window.location.hash).toBe('#plan/plan-1');
      },
    );

    it('says saved work could not be searched, and tries again on request', async () => {
      vi.mocked(searchServer).mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
      serverState.hits = [{ kind: 'plan', id: 'plan-1', title: 'Roadmap sprint', score: 90 }];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('roadmap');
      expect(await screen.findByText('We could not search your saved work.')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('Roadmap sprint')).toBeTruthy();
      expect(screen.queryByText('We could not search your saved work.')).toBeNull();
    });

    it('hides results from the previous query while the next request is pending', async () => {
      serverState.hits = [{ kind: 'plan', id: 'plan-1', title: 'Roadmap sprint', score: 90 }];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('roadmap');
      expect(await screen.findByText('Roadmap sprint')).toBeTruthy();

      vi.mocked(searchServer).mockImplementationOnce(() => new Promise(() => {}));
      typeIntoSearch('canvas');
      expect(screen.queryByText('Roadmap sprint')).toBeNull();
      await flushClientSearch();
      expect(screen.queryByText('Roadmap sprint')).toBeNull();
    });

    it('hides private results as soon as the account session changes', async () => {
      authState.signedIn = true;
      serverState.hits = [{ kind: 'plan', id: 'plan-1', title: 'First learner plan', score: 90 }];
      const view = render(
        <GlobalSearchDialog
          open
          onClose={mocks.onClose}
          workspaceExtras={false}
          audienceKey="learner-1:0"
        />,
      );

      await typeQuery('private');
      expect(await screen.findByText('First learner plan')).toBeTruthy();

      view.rerender(
        <GlobalSearchDialog
          open
          onClose={mocks.onClose}
          workspaceExtras={false}
          audienceKey="learner-1:0"
          authLoading
        />,
      );
      expect(screen.queryByText('First learner plan')).toBeNull();

      serverState.hits = [{ kind: 'plan', id: 'plan-2', title: 'Second learner plan', score: 90 }];
      view.rerender(
        <GlobalSearchDialog
          open
          onClose={mocks.onClose}
          workspaceExtras={false}
          audienceKey="learner-2:1"
        />,
      );

      expect(screen.queryByText('First learner plan')).toBeNull();
      expect(await screen.findByText('Second learner plan')).toBeTruthy();
    });
  });

  describe('flag-gated server hits', () => {
    const INTERVIEW_HIT: ServerSearchHit = {
      kind: 'interview',
      id: 'sess-1',
      title: 'Pairing board',
      score: 90,
    };
    const PLAN_HIT: ServerSearchHit = {
      kind: 'plan',
      id: 'plan-1',
      title: 'Roadmap sprint',
      score: 80,
    };
    // The interview board replaced saved canvases; a stale canvas hit from the
    // server has nowhere to open.
    it('drops canvas hits now that the interview board is the only board', async () => {
      authState.signedIn = true;
      serverState.hits = [
        { kind: 'canvas', id: 'canvas-1', title: 'Old canvas', score: 95 },
        PLAN_HIT,
      ];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('roadmap');
      await screen.findByText('Roadmap sprint');

      expect(screen.queryByText('Old canvas')).toBeNull();
      expect(screen.queryByText('Canvases')).toBeNull();
    });

    it('opens the plan that was searched, not the plans hub', async () => {
      authState.signedIn = true;
      serverState.hits = [PLAN_HIT];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('roadmap');
      fireEvent.click((await screen.findByText('Roadmap sprint')).closest('button')!);

      expect(workspaceNav.enterPlans).toHaveBeenCalledOnce();
      expect(takeKeepPlansHash()).toBe(true);
      expect(window.location.hash).toBe('#plan/plan-1');
    });

    it('opens the interview session that was searched', async () => {
      const runtime = createTestRuntime();
      authState.signedIn = true;
      serverState.hits = [{ kind: 'interview', id: 'sess-9', title: 'Loops mock', score: 70 }];
      render(
        <RuntimeProvider runtime={runtime}>
          <GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />
        </RuntimeProvider>,
      );

      await typeQuery('loops');
      fireEvent.click((await screen.findByText('Loops mock')).closest('button')!);

      expect(workspaceNav.enterCanvas).toHaveBeenCalledOnce();
      expect(takeResumeRequest(runtime)?.id).toBe('sess-9');
    });

    it('withholds the interview hit when interview_canvas is off', async () => {
      authState.signedIn = true;
      flagState.off.add('interview_canvas');
      serverState.hits = [INTERVIEW_HIT, PLAN_HIT];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('pairing');
      // The plan hit rides the same response, so this await proves the round
      // trip finished: the interview row is absent, not merely still pending.
      await screen.findByText('Roadmap sprint');

      expect(screen.queryByText('Pairing board')).toBeNull();
      expect(workspaceNav.enterCanvas).not.toHaveBeenCalled();
    });

    // /learn/plans enforces ['learn', 'plans']; a single-key `plans` read is
    // weaker than the route it advertises.
    it('gates a plan hit on the whole plans route, not just the plans key', async () => {
      authState.signedIn = true;
      flagState.off.add('learn');
      serverState.hits = [INTERVIEW_HIT, PLAN_HIT];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('pairing');
      await screen.findByText('Pairing board');

      expect(screen.queryByText('Roadmap sprint')).toBeNull();
      expect(screen.queryByText('Practice')).toBeNull();
    });
  });

  // Routing every hit kind through the route table closed a real hole (rows
  // walking into disabled routes) and opened a regression: a non-empty gate is
  // held closed until the config settles, so the palette's first frame had NO
  // catalog rows at all — for ~30s on a hung network. The index is bundled and
  // gates on `learn`, a fail-open flag; there is nothing there to wait for.
  describe('before the site config settles', () => {
    it('still offers bundled course and problem hits', async () => {
      flagState.settled = false;
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('Go (Micro)');
      expect(screen.getByText('Go (Micro)')).toBeTruthy();

      // Query-matched titles render split across highlight spans, so read the
      // whole row rather than a single text node.
      await typeQuery('Two Sum');
      expect(
        screen.getAllByRole('option').some((node) => /two sum/i.test(node.textContent ?? '')),
      ).toBe(true);
    });

    it('still offers a bundled category hit', async () => {
      flagState.settled = false;
      const category = getAllCategories()[0]!;
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery(category.title);
      expect(
        screen
          .getAllByRole('option')
          .some((node) => node.textContent === `${category.title}category`),
      ).toBe(true);
    });

    // Permissive is not blind: a stored `false` already in hand is honoured
    // before settle, so an operator's kill switch is not advertised for the
    // whole pre-settle window.
    it('withholds a destination whose flag the config already reports off', async () => {
      flagState.settled = false;
      flagState.off.add('plans');
      authState.signedIn = true;
      serverState.hits = [
        { kind: 'plan', id: 'plan-1', title: 'Roadmap sprint', score: 80 },
        { kind: 'interview', id: 'sess-1', title: 'Pairing board', score: 70 },
      ];
      render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

      await typeQuery('pairing');
      // The interview hit rides the same response and gates on fail-open flags, so
      // this proves both halves at once: the round trip finished, an unsettled
      // config is permissive, and the plan row is absent because the config
      // already reports `plans` off — not because it is still pending.
      await screen.findByText('Pairing board');

      expect(screen.queryByText('Roadmap sprint')).toBeNull();
    });
  });

  // The original defect, pinned from the other side: once the config HAS
  // settled, a route whose flag is off is absent from the no-typing list and
  // from the query that names it — command row and server hit alike.
  it('keeps the plans destination out of both lists once settled with plans off', async () => {
    flagState.settled = true;
    flagState.off.add('plans');
    authState.signedIn = true;
    serverState.hits = [
      { kind: 'plan', id: 'plan-1', title: 'Roadmap sprint', score: 80 },
      { kind: 'interview', id: 'sess-1', title: 'Pairing board', score: 70 },
    ];
    render(<GlobalSearchDialog open onClose={mocks.onClose} />);

    expect(screen.queryByText('Open Practice')).toBeNull();

    await typeQuery('plans');
    // Same response, ungated destination: the round trip is done.
    await screen.findByText('Pairing board');

    expect(screen.queryByText('Open Practice')).toBeNull();
    expect(screen.queryByText('Roadmap sprint')).toBeNull();
  });

  it('announces a guest sign-in wall on problem hits', async () => {
    lockState.verdict = { locked: true, reason: 'sign-in' };
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('Two Sum');

    expect(screen.getAllByText(', locked — sign in to unlock').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sign in').length).toBeGreaterThan(0);
    expect(screen.queryByText(', locked — Pro plan')).toBeNull();
  });

  it('announces plan locks on problem hits by plan, never by a retired token price', async () => {
    lockState.verdict = { locked: true, reason: 'plan' };
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    await typeQuery('Two Sum');

    expect(screen.getAllByText(', locked — Pro plan').length).toBeGreaterThan(0);
    expect(screen.queryByText('1 token')).toBeNull();
    expect(screen.queryByText(', locked — one token or Pro')).toBeNull();
  });

  it('renders a clear search button when typing and clears query on click', async () => {
    render(<GlobalSearchDialog open onClose={mocks.onClose} workspaceExtras={false} />);

    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();

    await typeQuery('Two Sum');
    const clearBtn = screen.getByRole('button', { name: 'Clear search' });
    expect(clearBtn).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Close search' })).toBeTruthy();

    fireEvent.click(clearBtn);
    const input = screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement;
    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('routes standalone page actions through navigateToAppUrl and respects recording cancel on plan hits', async () => {
    window.history.replaceState(null, '', '/learn/studio#keep-me');
    const prevConfirm = window.confirm;
    window.confirm = vi.fn(() => false);
    try {
      authState.signedIn = true;
      serverState.hits = [{ kind: 'plan', id: 'plan-77', title: 'Guarded sprint', score: 90 }];
      setPendingRecordingRisk('interview-audio', true);

      render(<GlobalSearchDialog open onClose={mocks.onClose} />);

      await typeQuery('guarded');
      fireEvent.click((await screen.findByText('Guarded sprint')).closest('button')!);

      expect(window.confirm).toHaveBeenCalledTimes(1);
      expect(workspaceNav.enterPlans).not.toHaveBeenCalled();
      expect(takeKeepPlansHash()).toBe(false);
      expect(window.location.hash).toBe('#keep-me');
      expect(mocks.onClose).not.toHaveBeenCalled();

      serverState.hits = [
        { kind: 'interview', id: 'iv-99', title: 'Guarded mock interview', score: 90 },
      ];
      await typeQuery('interview');
      fireEvent.click((await screen.findByText('Guarded mock interview')).closest('button')!);
      expect(window.confirm).toHaveBeenCalledTimes(2);
      expect(workspaceNav.enterCanvas).not.toHaveBeenCalled();
      expect(mocks.onClose).not.toHaveBeenCalled();

      setPendingRecordingRisk('interview-audio', false);
      await typeQuery('blindspot');
      fireEvent.click(screen.getByText('Algorithm Recall Quiz').closest('button')!);
      expect(workspaceNav.navigateToAppUrl).toHaveBeenCalledWith('/learn/dojo/quiz');
      expect(mocks.onClose).toHaveBeenCalledOnce();
    } finally {
      window.confirm = prevConfirm;
      __resetPendingRecordingGuardForTests();
    }
  });

  it('scopes commands, placeholders, client catalog, and server requests by active product mode', async () => {
    authState.signedIn = true;
    jobsAccessState.allowed = true;

    window.history.replaceState(null, '', '/erp/workspace');
    serverState.hits = [
      { kind: 'erp_invoice', id: 'inv-1', title: 'Invoice #1042', category: 'erp', score: 95 },
      { kind: 'plan', id: 'plan-leak', title: 'Leaked Learn Sprint', score: 90 },
      { kind: 'job_application', id: 'job-leak', title: 'Leaked Jobs Role', score: 90 },
    ];
    const erpView = render(<GlobalSearchDialog open onClose={mocks.onClose} />);
    const erpInput = screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement;
    expect(erpInput.placeholder).toContain('ERP');
    expect(screen.queryByText('Open Practice')).toBeNull();
    expect(screen.queryByText('Linear Jobs')).toBeNull();
    await typeQuery('inv');
    expect(await screen.findByText('Invoice #1042')).toBeTruthy();
    expect(screen.queryByText('Leaked Learn Sprint')).toBeNull();
    expect(screen.queryByText('Leaked Jobs Role')).toBeNull();
    expect(searchServer).toHaveBeenLastCalledWith('inv', 20, expect.anything(), { scope: 'erp' });
    await typeQuery('Two Sum');
    expect(screen.queryByText('Two Sum')).toBeNull();
    await typeQuery('settings');
    fireEvent.click((await screen.findByText('Open settings')).closest('button')!);
    expect(workspaceNav.navigateToAppUrl).toHaveBeenCalledWith('/erp/settings');
    erpView.unmount();

    window.history.replaceState(null, '', '/jobs/pipeline');
    serverState.hits = [
      {
        kind: 'job_application',
        id: 'job-1',
        title: 'Senior Systems Engineer',
        category: 'jobs',
        score: 95,
      },
      {
        kind: 'erp_invoice',
        id: 'inv-leak',
        title: 'Leaked ERP Invoice',
        category: 'erp',
        score: 90,
      },
    ];
    const jobsView = render(<GlobalSearchDialog open onClose={mocks.onClose} />);
    const jobsInput = screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement;
    expect(jobsInput.placeholder).toContain('jobs');
    expect(screen.queryByText('Open Practice')).toBeNull();
    await typeQuery('senior');
    expect(await screen.findByText('Senior Systems Engineer')).toBeTruthy();
    expect(screen.queryByText('Leaked ERP Invoice')).toBeNull();
    expect(searchServer).toHaveBeenLastCalledWith('senior', 20, expect.anything(), {
      scope: 'jobs',
    });
    jobsView.unmount();

    window.history.replaceState(null, '', '/learn');
  });
});

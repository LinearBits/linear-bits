/**
 * Decides whether the welcome dock is on screen, and owns its run.
 *
 * The lazy chunk `App.tsx` mounts once the free room (Two Sum) is open and the
 * dock is wanted. It shows only while that problem page is the screen:
 *
 *  - a pending request (a "Try free room" CTA, `/start`) restarts it at step one;
 *  - otherwise a run left mid-way carries on, so a reload lands where it was;
 *  - closed or finished, it stays away until the next request.
 *
 * Leaving the page hides it and keeps the run. While it is up, the problem
 * page's own tour stands down (`setWelcomeDockActive`) and is marked seen, so
 * closing the dock does not start a second tour of the same page.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { track, type AnalyticsParams } from '@/lib/analytics/track';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { recallMapPath } from '@/lib/navigation/learnMapRoute';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pingActivity } from '@/platform/api/learningActivityApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import {
  learningProfileWithEdit,
  normalizeLearningProfile,
} from '@/surfaces/learning/learn/dashboard/learningInsights';
import { markPageTourSeen } from '@/surfaces/learning/learn/tour/tourState';
import { setWelcomeDockActive } from '@/surfaces/learning/learn/tour/tourStore';
import { tourSurfaceOf } from '@/surfaces/learning/learn/tour/tourSurface';
import {
  learnProfileSnapshot,
  saveLearnProfile,
  useLearnProfile,
} from '@/store/persistence/learnProfile';
import { writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  FREE_ROOM_ITEM_ID,
  subscribeWelcomeDockRequest,
  takeWelcomeDockRequest,
} from '../freeRoom';
import {
  goalForWhen,
  isOnboardingCompleted,
  isWhenId,
  markOnboardingCompleted,
  whenOption,
  type WhenId,
} from '../onboardingState';
import { WelcomeDock } from './WelcomeDock';
import { WELCOME_DOCK_ANALYTICS_STEP, WELCOME_DOCK_RECALL } from './welcomeDockSteps';
import {
  FRESH_WELCOME_DOCK,
  WELCOME_DOCK_STEPS,
  readWelcomeDockState,
  writeWelcomeDockState,
  type WelcomeDockState,
} from './welcomeDockState';

interface DockRun {
  /** Bumped by every fresh request, so a restart remounts the card at step one. */
  readonly id: number;
  readonly state: WelcomeDockState;
}

function useDockSyncTick(runtime: AppRuntime): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const stopUrl = subscribeAppUrl(bump);
    const stopRequests = subscribeWelcomeDockRequest(runtime, bump);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.WELCOME_DOCK_STATE || event.key === null) bump();
    };
    window.addEventListener('popstate', bump);
    window.addEventListener('storage', onStorage);
    return () => {
      stopUrl();
      stopRequests();
      window.removeEventListener('popstate', bump);
      window.removeEventListener('storage', onStorage);
    };
  }, [runtime]);
  return tick;
}

/** Closing the dock hands focus back to the page instead of dropping it on <body>. */
function handFocusBack(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.closest('.wdock')) {
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }
}

function samePosition(a: WelcomeDockState, b: WelcomeDockState): boolean {
  return (
    a.status === b.status &&
    a.step === b.step &&
    a.recall === b.recall &&
    a.landingRecall === b.landingRecall
  );
}

export function WelcomeDockHost() {
  const runtime = useAppRuntime();
  const { route, hubPage, problemFocused, activeItemId, navigateToAppUrl, enterCourseMap } =
    useWorkspaceNavigation();
  const onFreeRoom =
    tourSurfaceOf({ route, hubPage, problemFocused }) === 'problem' &&
    activeItemId === FREE_ROOM_ITEM_ID;
  const syncTick = useDockSyncTick(runtime);
  const auth = useAuthOptional();
  const { canMark: canSavePersonalization } = usePersonalizationAccess();

  const [run, setRun] = useState<DockRun | null>(null);
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!onFreeRoom) return;
    const request = takeWelcomeDockRequest(runtime);
    if (request) {
      const state: WelcomeDockState =
        request === 'direct'
          ? FRESH_WELCOME_DOCK
          : { ...FRESH_WELCOME_DOCK, step: 'recall', landingRecall: request };
      writeWelcomeDockState(runtime, state);
      setRun((current) => ({ id: (current?.id ?? 0) + 1, state }));
      return;
    }
    const saved = readWelcomeDockState(runtime);
    if (saved?.status !== 'open' && runRef.current?.state.status === 'open') handFocusBack();
    setRun((current) => {
      if (saved?.status !== 'open') return null;
      const same =
        current != null &&
        samePosition(current.state, saved) &&
        current.state.reported?.join(',') === saved.reported?.join(',');
      return same ? current : { id: current?.id ?? 0, state: saved };
    });
  }, [onFreeRoom, runtime, syncTick]);

  const visible = onFreeRoom && run !== null && run.state.status === 'open';

  useEffect(() => {
    if (!visible) return;
    markPageTourSeen('problem');
    setWelcomeDockActive(true);
    return () => setWelcomeDockActive(false);
  }, [visible]);

  const update = useCallback(
    (patch: Partial<WelcomeDockState>) => {
      const current = runRef.current;
      if (!current) return false;
      const saved = readWelcomeDockState(runtime);
      // A queued click in this tab must not overwrite a close or an advance in another tab.
      if (saved?.status !== 'open' || !samePosition(current.state, saved)) {
        const next = saved?.status === 'open' ? { ...current, state: saved } : null;
        if (!next) handFocusBack();
        runRef.current = next;
        setRun(next);
        return false;
      }
      const next: DockRun = { ...current, state: { ...saved, ...patch } };
      runRef.current = next;
      writeWelcomeDockState(runtime, next.state);
      setRun(next);
      return true;
    },
    [runtime],
  );

  const step = run?.state.step ?? 'welcome';
  const recall = run?.state.recall ?? null;
  const account: 'member' | 'guest' | 'none' =
    auth == null || auth.loading || !auth.configured || auth.authUnavailable
      ? 'none'
      : auth.profile && !auth.isAnonymous
        ? 'member'
        : 'guest';

  const prepWindow = normalizeLearningProfile(useLearnProfile().profile).prepWindow;
  const pace = isWhenId(prepWindow) ? prepWindow : '';

  /* ── analytics, in the `/start` funnel's vocabulary ────────────────── */
  // Once per funnel screen per run. The screens already reported live in the
  // saved run: a ref here forgot them on every reload, so a learner who came
  // back to Two Sum (or stepped Back and forward again) was counted twice.
  useEffect(() => {
    const current = runRef.current?.state;
    if (!visible || !current) return;
    const mapped = WELCOME_DOCK_ANALYTICS_STEP[step];
    const reported = readWelcomeDockState(runtime)?.reported ?? current.reported ?? [];
    if (reported.includes(mapped)) return;
    if (!update({ reported: [...reported, mapped] })) return;
    const params: AnalyticsParams = { step: mapped, surface: 'onboarding' };
    if (mapped === 'done' && pace) params.when = pace;
    track('onboarding_step_view', params);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mapped step per run
  }, [visible, run?.id, step]);

  /* ── the finish, like `/start#done` ───────────────────────────────── */
  useEffect(() => {
    if (!onFreeRoom || (!visible && run?.state.status !== 'finished')) return;
    if (step !== 'finish' && run?.state.status !== 'finished') return;
    writeStorageText(STORAGE_KEYS.LEARN_WELCOME_DISMISSED, '1');
    if (!isOnboardingCompleted({ durableOnly: canSavePersonalization })) {
      markOnboardingCompleted(canSavePersonalization);
    }
  }, [onFreeRoom, visible, step, canSavePersonalization, run?.state.status]);

  const goTo = useCallback(
    (delta: 1 | -1) => {
      const at = WELCOME_DOCK_STEPS.indexOf(runRef.current?.state.step ?? 'welcome');
      const next = WELCOME_DOCK_STEPS[at + delta];
      if (next) update({ step: next });
    },
    [update],
  );

  const end = useCallback(
    (status: 'closed' | 'finished') => {
      const current = runRef.current?.state;
      if (!current || !update({ status })) return false;
      if (status === 'closed') {
        track('onboarding_skip', {
          step: WELCOME_DOCK_ANALYTICS_STEP[current.step],
          surface: 'onboarding',
        });
      }
      handFocusBack();
      return true;
    },
    [update],
  );

  // The X on the last step is the end of the tour, not a skip.
  const close = useCallback(
    () => end(runRef.current?.state.step === 'finish' ? 'finished' : 'closed'),
    [end],
  );

  const signedIn = account === 'member';
  const answer = useCallback(
    (index: number) => {
      if (runRef.current?.state.recall != null) return;
      if (!update({ recall: index })) return;
      const correct = index === WELCOME_DOCK_RECALL.answer;
      track('onboarding_room_complete', {
        pattern: 'hash-map',
        outcome: correct ? 'correct' : 'wrong',
        surface: 'onboarding',
      });
      // Activation telemetry (migration 281), as the `/start` walk sent it. A
      // guest is counted after sign-in by the guest import instead.
      if (signedIn) void pingActivity('onboarding_room');
    },
    [signedIn, update],
  );

  const choosePace = useCallback(
    (when: WhenId) => {
      const stored = learnProfileSnapshot(canSavePersonalization).profile;
      const profile = normalizeLearningProfile(stored);
      const load = whenOption(when);
      saveLearnProfile(
        learningProfileWithEdit(stored, {
          goal: profile.goal || goalForWhen(when),
          prepWindow: when,
          dailyMinutes: load ? load.dailyMinutes : profile.dailyMinutes,
        }),
        canSavePersonalization,
      );
    },
    [canSavePersonalization],
  );

  const signIn = useCallback(() => {
    const signupOpen = auth?.providers.signup?.enabled !== false;
    openAuthDialog({
      tab: signupOpen ? 'signup' : 'login',
      source: 'welcome-dock',
      onClose: () => auth?.clearAuthCallbackError(),
    });
  }, [auth]);

  const openMap = useCallback(() => {
    const current = runRef.current?.state;
    if (!current || !end('finished')) return;
    const result =
      current.recall === null
        ? current.landingRecall
        : current.recall === WELCOME_DOCK_RECALL.answer
          ? 'correct'
          : 'wrong';
    if (result) navigateToAppUrl(recallMapPath(FREE_ROOM_ITEM_ID, result));
    else enterCourseMap();
  }, [end, enterCourseMap, navigateToAppUrl]);

  if (!visible || !run) return null;

  return (
    <WelcomeDock
      key={run.id}
      step={step}
      recall={recall}
      landingRecall={run.state.landingRecall}
      pace={pace}
      account={account}
      onNext={() => goTo(1)}
      onBack={() => goTo(-1)}
      onClose={close}
      onExplore={() => end('closed')}
      onAnswer={answer}
      onChoosePace={choosePace}
      onSignIn={signIn}
      onOpenMap={openMap}
    />
  );
}

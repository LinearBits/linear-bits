import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImagesIcon,
  LockIcon,
  RefreshCwIcon,
  XIcon,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
import {
  adminEmailAllowedForProfile,
  profileCanAccessModule,
  resolveAdminRole,
} from '@linearbits/shared/permissions';
import type { Item } from '@/content';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  accountQuery,
  invalidateAccountQueries,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { tokenCount } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useUnlockPrompt } from '@/surfaces/learning/learn/premium/unlockPrompt';
import { useStaffAccess } from '@/store/billing/staffAccess';
import {
  clearSceneTopicCache,
  sortSceneSamplesByReactions,
} from '@/surfaces/learning/learn/scenes/sceneBookApi';
import { resolveSceneBookProblemId } from '@/surfaces/learning/learn/scenes/sceneBookIndex';
import { sceneLocked, spentSceneFrameLabel } from '@/surfaces/learning/learn/scenes/sceneLock';
import { hasFrontIllustration, isRemovedSceneSample } from '@/content/removedIllustrations';
import type { SceneBookEntry, SceneSample } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
import { isTransportSpaceActivator } from '@/lib/canvas/transportKeyboard';
import {
  FRONT_SCENE_ID,
  readPinnedDefaultScene,
  usePinnedDefaultScene,
  useProblemSceneReactions,
  type SceneReactionId,
} from '@/store/persistence/scenePreferences';
import { chooseSceneChoice, clearSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { ContentReactionBar } from '@/surfaces/learning/reactions/ContentReactionBar';
import { sceneContentReactionEntityId } from '@/surfaces/learning/reactions/contentReactionTarget';
import {
  OperatorContentInfoButton,
  type OperatorInfoRow,
} from '@/surfaces/learning/learn/operator/OperatorContentInfoButton';
import { loadIllustrationMetadata } from '@/surfaces/learning/learn/operator/operatorContentMetadata';
import { ProblemIllustration } from './ProblemIllustration';
import { ProblemMemoryVisual } from './ProblemMemoryVisual';
import type { ProblemStudioMemory } from './problemStudioMemory';
import { useStepGallery } from './useStepGallery';
import './problem-illustration.css';
import './illustration-photo-gallery.css';

/** Dwell time on each Scene Book plate before the gallery advances. */
export const SCENE_ILLUSTRATION_AUTOPLAY_MS = 4000;

function ScenePinGlyph({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="illustration-photo-gallery__glyph"
    >
      <circle cx="8" cy="8" r="6.25" fill="currentColor" fillOpacity={active ? '0.2' : '0.1'} />
      <path
        d="M5.75 3.25h4.5a.75.75 0 0 1 .58 1.22L9.7 5.88v2.05l1.42 1.18a.65.65 0 0 1-.42 1.14H5.3a.65.65 0 0 1-.42-1.14L6.3 7.93V5.88L5.17 4.47a.75.75 0 0 1 .58-1.22Z"
        fill="currentColor"
        fillOpacity={active ? '0.34' : '0.16'}
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M8 10.25v3.25" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);

  useEffect(() => {
    const sync = () => setVisible(!document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return visible;
}

/**
 * False once the gallery is observed less than half on screen. Starts true: the
 * observer reports the initial state within a frame, and an environment without
 * a working observer keeps a learner-started play going.
 *
 * `mounted` says whether the element behind `ref` is rendered. The gallery
 * renders nothing while it has no frames — the first render of every problem
 * without a front scene, as its Scene Book entry loads — so an effect bound to
 * the ref alone ran once against `null` and never observed anything, or kept
 * watching a section that had been unmounted and latched "off screen".
 */
function useMostlyOnScreen(ref: RefObject<HTMLElement | null>, mounted: boolean): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const node = mounted ? ref.current : null;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setOnScreen(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setOnScreen(entry.isIntersecting && entry.intersectionRatio >= 0.49);
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted, ref]);
  return onScreen;
}

function useSceneGalleryAutoplay(
  rootRef: RefObject<HTMLElement | null>,
  mounted: boolean,
  total: number,
  index: number,
  setIndex: (next: number) => void,
): {
  playing: boolean;
  advancing: boolean;
  setHoverHeld: (held: boolean) => void;
  togglePaused: () => void;
  resetAutoplay: () => void;
} {
  const pageVisible = usePageVisible();
  // Off-screen (scrolled away in the widget deck) a playing gallery stays put
  // instead of decoding and blurring a full-size plate every few seconds.
  const inView = useMostlyOnScreen(rootRef, mounted);
  // null is the resting state: the gallery never starts on its own.
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  // A pointer resting on the plate holds it without changing the Space playback setting.
  const [hoverHeld, setHoverHeld] = useState(false);
  const wantsPlay = userPaused === false;
  const playing = total > 1 && pageVisible && inView && wantsPlay;
  const advancing = playing && !hoverHeld;

  useEffect(() => {
    if (!advancing) return;
    const id = window.setInterval(() => {
      setIndex((index + 1) % total);
    }, SCENE_ILLUSTRATION_AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [index, advancing, setIndex, total]);

  const togglePaused = useCallback(() => setUserPaused(wantsPlay), [wantsPlay]);
  const resetAutoplay = useCallback(() => setUserPaused(null), []);

  return {
    playing,
    advancing,
    setHoverHeld,
    togglePaused,
    resetAutoplay,
  };
}

const LazySceneArtwork = lazy(() =>
  import('@/surfaces/learning/learn/scenes/sceneArtwork').then((module) => ({
    default: module.SceneArtwork,
  })),
);

function sceneEntryIdForItem(item: Item): string | undefined {
  return resolveSceneBookProblemId(item.id) ?? resolveSceneBookProblemId(item.pluginId);
}

function sceneBookEntryQuery(entryId: string): AccountQuery<SceneBookEntry | null> {
  return accountQuery(['learning', 'scene-book-entry', entryId], () =>
    import('@/surfaces/learning/learn/scenes/sceneRecallLoader').then(({ loadSceneBookEntry }) =>
      loadSceneBookEntry(entryId),
    ),
  );
}

function useProblemSceneEntry(item: Item): {
  entry: SceneBookEntry | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
} {
  const scenesEnabled = useFeatureFlag('scenes');
  const authReady = useAuthOptional()?.loading !== true;
  const entryId = sceneEntryIdForItem(item);
  const query = scenesEnabled && entryId ? sceneBookEntryQuery(entryId) : null;
  // An entry already read stays on screen while auth settles; a read waits for it.
  const read = useAccountQuery(query, { enabled: authReady });
  // A retry after a failure reads as loading again, not as the old failure.
  const retrying = read.isError && read.isFetching;
  return {
    entry: query ? (read.data ?? null) : null,
    loading: !!query && (read.isPending || retrying),
    error: !!query && read.isError && !retrying,
    retry: () => {
      if (query) void invalidateAccountQueries(query.key);
    },
  };
}

function SceneArtworkFrame({ sample }: { sample: SceneSample }) {
  return (
    <Suspense
      fallback={
        <span
          className="illustration-photo-gallery__scene-art illustration-photo-gallery__scene-art--loading"
          aria-hidden="true"
        />
      }
    >
      <LazySceneArtwork sample={sample} className="illustration-photo-gallery__scene-art" />
    </Suspense>
  );
}

/**
 * A withheld plate, on its easel.
 *
 * The reader keeps the frame, the plate number and the authored title, and
 * gets the unlock in the one place they are already looking. Live traffic
 * should not land here; this is the leftover `locked: true` path.
 */
function LockedSceneFrame({ sample, index }: { sample: SceneSample; index: number }) {
  const { ask, offer, planLabel, prompt, reloadWallet } = useUnlockPrompt();
  const entitlements = useOptionalEntitlements();
  const planStillUnread = planPayloadUnread(entitlements) && offer.signedIn;
  const planUnread = entitlements?.meError === true && offer.signedIn;
  const staff = useStaffAccess();
  if (staff) return <SceneArtworkFrame sample={sample} />;
  // A scene is part of its PROBLEM, not a purchase of its own — the same token
  // opens every plate on it — so a reader whose allowance covers that price is
  // shown the price, never a subscription.
  const label = offer.walletPending
    ? 'Checking your tokens…'
    : ask === 'sign-in'
      ? 'Sign in free'
      : planStillUnread
        ? 'Checking your plan…'
        : ask === 'token' && offer.cost !== null
          ? `Opens with this problem — ${tokenCount(offer.cost)}`
          : planUnread
            ? 'We could not confirm your plan'
            : offer.walletKnown
              ? spentSceneFrameLabel(planLabel, offer.cost, offer.balance)
              : 'Your token balance could not be read just now';
  return (
    <button
      tabIndex={0}
      type="button"
      className="illustration-photo-gallery__scene-locked nowheel nodrag"
      data-scene-locked=""
      aria-label={`${sample.title} is locked — ${label}`}
      onClick={() => {
        if (offer.walletPending || planStillUnread) return;
        if (planUnread) {
          void entitlements?.refresh?.();
          return;
        }
        if (ask === 'plan' && !offer.walletKnown) {
          void reloadWallet();
          return;
        }
        prompt({ source: 'locked-scene-plate', featureLabel: sample.title });
      }}
    >
      <SceneArtworkFrame sample={sample} />
      <span className="illustration-photo-gallery__scene-locked-overlay">
        <span className="illustration-photo-gallery__scene-locked-label">
          Illustration {String(index).padStart(2, '0')}
        </span>
        <strong>{sample.title}</strong>
        <span className="illustration-photo-gallery__scene-locked-cta">
          <LockIcon aria-hidden="true" />
          {label}
        </span>
      </span>
    </button>
  );
}

/** Gallery index of the first code-drawn plate, or 0 when the book has none. */
function firstDrawnPlateIndex(samples: readonly SceneSample[], frontOffset: number): number {
  const unlocked = samples.findIndex(
    (sample) => sample.art.kind === 'drawn' && !sceneLocked(sample),
  );
  if (unlocked >= 0) return unlocked + frontOffset;
  const anyDrawn = samples.findIndex((sample) => sample.art.kind === 'drawn');
  return anyDrawn >= 0 ? anyDrawn + frontOffset : 0;
}

function FrontSceneArtwork({
  item,
  input,
  memory,
}: {
  item: Item;
  input: unknown;
  memory: ProblemStudioMemory | undefined;
}) {
  return (
    <div
      className="illustration-photo-gallery__scene-art illustration-photo-gallery__scene-art--front"
      data-front-scene=""
    >
      <Suspense
        fallback={
          <span
            className="illustration-photo-gallery__scene-art illustration-photo-gallery__scene-art--loading"
            aria-hidden="true"
          />
        }
      >
        {memory ? (
          <ProblemMemoryVisual memory={memory} emphasis="story" input={input} />
        ) : (
          <ProblemIllustration item={item} input={input} />
        )}
      </Suspense>
    </div>
  );
}

function SceneIllustrationGallery({
  entry,
  item,
  input,
  memory,
  loading,
  error,
  retry,
}: {
  entry: SceneBookEntry | null;
  item: Item;
  input: unknown;
  memory: ProblemStudioMemory | undefined;
  loading: boolean;
  error: boolean;
  retry: () => void;
}) {
  const problemId = entry?.problem.id ?? sceneEntryIdForItem(item) ?? item.id;
  const showFront = hasFrontIllustration(problemId);
  const frontOffset = showFront ? 1 : 0;
  const { canMark, canSave, needsSignIn, pending, requireAccount } = usePersonalizationAccess({
    source: 'scene-gallery-pin',
    title: 'Lock your default scene with Pro',
    lede: 'Pro lets you pin your favorite scene for any problem and freeze gallery autoplay.',
  });
  const [pinnedSceneId, setPinnedSceneId] = usePinnedDefaultScene(problemId);
  const problemReactions = useProblemSceneReactions(problemId);
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.userId) && auth?.isAnonymous === false;
  const adminRole = resolveAdminRole(auth?.profile ?? null);
  const canManagePlatformDefault =
    signedIn &&
    (adminRole === 'owner' || adminRole === 'admin') &&
    !auth?.loading &&
    !auth?.impersonating &&
    adminEmailAllowedForProfile(auth?.profile) &&
    profileCanAccessModule(auth?.profile ?? null, 'content', 'manage');
  const [savedPlatformDefault, setSavedPlatformDefault] = useState<{
    problemId: string;
    sceneId: string;
  } | null>(null);
  const [savingPlatformDefault, setSavingPlatformDefault] = useState(false);
  const [platformDefaultStatus, setPlatformDefaultStatus] = useState('');
  const [showAll, setShowAll] = useState(false);
  const overviewId = useId();
  const showAllButtonRef = useRef<HTMLButtonElement>(null);
  const closeOverviewRef = useRef<HTMLButtonElement>(null);
  const platformDefaultId =
    savedPlatformDefault?.problemId === problemId
      ? savedPlatformDefault.sceneId
      : entry?.platformDefaultSceneId;

  // The local override yields once the refreshed entry reports the default; the
  // status line stays, or the refresh would erase "saved" the moment it arrives.
  useEffect(() => {
    setSavedPlatformDefault(null);
  }, [problemId, entry?.platformDefaultSceneId]);
  // The gallery is not keyed by problem, so a save that resolves after the
  // reader pages on must not report, or keep a slide, on the next problem.
  const currentProblemId = useRef(problemId);
  useLayoutEffect(() => {
    currentProblemId.current = problemId;
    keepSlideForDefault.current = null;
  }, [problemId]);
  useEffect(() => {
    setPlatformDefaultStatus('');
    setShowAll(false);
  }, [problemId]);
  useEffect(() => {
    if (showAll) closeOverviewRef.current?.focus();
  }, [showAll]);
  // Set when this reader makes the visible slide the default, so the lead logic
  // does not jump them to their own pin the instant the default id changes.
  const keepSlideForDefault = useRef<string | null>(null);

  // Snapshot initial preferences per problem/entry load so reacting or pinning
  // mid-view never reorders the slides underneath the reader's cursor.
  // Guest votes stay in local storage until sign-in and do not reorder the book.
  const entryKey = `${problemId}:${entry?.samples.map((s) => s.id).join(',') ?? ''}:${platformDefaultId ?? ''}`;
  const sortSnapshotRef = useRef<{
    key: string;
    pinnedSceneId: string | undefined;
    reactions: Readonly<Record<string, SceneReactionId>>;
  } | null>(null);
  if (sortSnapshotRef.current?.key !== entryKey) {
    sortSnapshotRef.current = {
      key: entryKey,
      pinnedSceneId: canMark ? pinnedSceneId : undefined,
      reactions: signedIn ? problemReactions : {},
    };
  }

  const samples = useMemo(() => {
    const raw = (entry?.samples ?? []).filter(
      (sample) => !isRemovedSceneSample(problemId, sample.id),
    );
    const snapshot = sortSnapshotRef.current?.key === entryKey ? sortSnapshotRef.current : null;
    return sortSceneSamplesByReactions(raw, {
      pinnedSceneId: snapshot?.pinnedSceneId,
      platformDefaultSceneId: platformDefaultId,
      userReactions: snapshot?.reactions,
    });
  }, [entry, entryKey, platformDefaultId, problemId]);

  const frameCount = samples.length + frontOffset;
  const total = Math.max(1, frameCount);
  const effectivePinnedId =
    canMark && (showFront || pinnedSceneId !== FRONT_SCENE_ID) ? pinnedSceneId : undefined;
  const pinnedIndex = useMemo(() => {
    if (!effectivePinnedId) return -1;
    if (effectivePinnedId === FRONT_SCENE_ID) return showFront ? 0 : -1;
    const sampleIdx = samples.findIndex((s) => s.id === effectivePinnedId && !sceneLocked(s));
    return sampleIdx >= 0 ? sampleIdx + frontOffset : -1;
  }, [effectivePinnedId, frontOffset, samples, showFront]);

  const drawnLead = memory && showFront ? 0 : firstDrawnPlateIndex(samples, frontOffset);
  const platformDefaultSampleIndex = platformDefaultId
    ? samples.findIndex((scene) => scene.id === platformDefaultId && !sceneLocked(scene))
    : -1;
  const platformDefaultIndex =
    platformDefaultId === FRONT_SCENE_ID
      ? showFront
        ? 0
        : -1
      : platformDefaultSampleIndex >= 0
        ? platformDefaultSampleIndex + frontOffset
        : -1;
  const openingLead =
    pinnedIndex >= 0 ? pinnedIndex : platformDefaultIndex >= 0 ? platformDefaultIndex : drawnLead;
  const defaultPinned = pinnedIndex >= 0;

  const persistChoice = useCallback(
    (next: number) => {
      // Do not overwrite an explicit Pro pin when scrubbing with arrows.
      if (canMark && effectivePinnedId && readPinnedDefaultScene(problemId)) return;
      const chosen = next >= frontOffset ? samples[next - frontOffset] : undefined;
      if (entry && chosen && !sceneLocked(chosen))
        chooseSceneChoice(entry.problem.id, chosen.id, canSave);
    },
    [entry, samples, canMark, canSave, effectivePinnedId, frontOffset, problemId],
  );
  const { rootRef, index, setIndex } = useStepGallery(total, persistChoice);
  const leadKey = `${item.id}:${openingLead}:${effectivePinnedId ?? ''}:${platformDefaultId ?? ''}`;
  const appliedLead = useRef<string | null>(null);
  const leadPending =
    (pinnedIndex >= 0 || platformDefaultIndex >= 0 || drawnLead > 0) &&
    appliedLead.current !== leadKey;
  useLayoutEffect(() => {
    if (appliedLead.current === leadKey) return;
    appliedLead.current = leadKey;
    if (keepSlideForDefault.current && keepSlideForDefault.current === platformDefaultId) {
      keepSlideForDefault.current = null;
      if (platformDefaultIndex >= 0) setIndex(platformDefaultIndex);
      return;
    }
    setIndex(openingLead);
  }, [openingLead, leadKey, platformDefaultId, platformDefaultIndex, setIndex]);
  const { playing, advancing, setHoverHeld, togglePaused, resetAutoplay } = useSceneGalleryAutoplay(
    rootRef,
    frameCount > 0,
    total,
    index,
    setIndex,
  );
  const activeIndex = Math.min(leadPending ? openingLead : index, total - 1);
  const sample = activeIndex >= frontOffset ? samples[activeIndex - frontOffset] : undefined;
  const activeSceneId = sample?.id ?? (showFront ? FRONT_SCENE_ID : '');
  const activeSceneLocked = sample ? sceneLocked(sample) : false;
  const activeIsPlatformDefault = Boolean(platformDefaultId && platformDefaultId === activeSceneId);
  const isActivePinned = Boolean(effectivePinnedId && effectivePinnedId === activeSceneId);
  const frontTitle = memory?.sceneTitle || `${item.title} problem illustration`;
  const activeTitle = sample?.title ?? frontTitle;
  const sampleSrc =
    sample && !sceneLocked(sample) && sample.art.kind === 'image' ? sample.art.src : undefined;
  const operatorRows: OperatorInfoRow[] = [
    { label: 'Problem ID', value: problemId },
    { label: 'Illustration ID', value: activeSceneId },
    {
      label: 'Type',
      value: sample
        ? sample.art.kind === 'image'
          ? 'Image asset'
          : 'Code-drawn scene'
        : memory
          ? 'Problem memory visual'
          : 'Generated problem illustration',
    },
  ];
  if (sampleSrc) operatorRows.push({ label: 'Artwork path', value: sampleSrc });
  if (sample && activeSceneLocked) operatorRows.push({ label: 'Learner view', value: 'Locked' });
  const reactionEntityId =
    frameCount > 0 ? sceneContentReactionEntityId(problemId, activeSceneId) : null;

  useEffect(() => {
    resetAutoplay();
  }, [item.id, openingLead, resetAutoplay]);

  const select = (next: number) => {
    const clamped = Math.max(0, Math.min(next, total - 1));
    setIndex(clamped);
    if (canMark && effectivePinnedId && readPinnedDefaultScene(problemId)) return;
    const chosen = clamped >= frontOffset ? samples[clamped - frontOffset] : undefined;
    if (entry && chosen && !sceneLocked(chosen))
      chooseSceneChoice(entry.problem.id, chosen.id, canSave);
  };

  const closeOverview = () => {
    setShowAll(false);
    showAllButtonRef.current?.focus();
  };

  const handleTogglePinDefault = () => {
    if (activeSceneLocked) return;
    if (!canMark) {
      requireAccount();
      return;
    }
    if (isActivePinned) {
      setPinnedSceneId(null);
      clearSceneChoice(problemId, true);
    } else {
      setPinnedSceneId(activeSceneId);
      if (sample) {
        chooseSceneChoice(problemId, sample.id, true);
      }
      resetAutoplay();
    }
  };

  const handleSetPlatformDefault = async () => {
    if (!canManagePlatformDefault || !entry || activeSceneLocked || savingPlatformDefault) return;
    setSavingPlatformDefault(true);
    setPlatformDefaultStatus('');
    const stillHere = () => currentProblemId.current === problemId;
    try {
      const { readPlatformSceneDefaultVersion, setPlatformSceneDefault } =
        await import('@/surfaces/learning/learn/operator/platformSceneDefaultApi');
      const expectedVersion = await readPlatformSceneDefaultVersion(
        problemId,
        activeSceneId,
        showFront,
      );
      const result = await setPlatformSceneDefault(problemId, activeSceneId, expectedVersion);
      if (!stillHere()) {
        if (result.ok) clearSceneTopicCache();
        return;
      }
      if (!result.ok) {
        if (result.status === 409) {
          setSavedPlatformDefault(null);
          clearSceneTopicCache();
          retry();
          throw new Error('The illustration changed elsewhere. Reload and try again.');
        }
        throw new Error(result.error);
      }
      keepSlideForDefault.current = activeSceneId;
      setSavedPlatformDefault({ problemId, sceneId: activeSceneId });
      clearSceneTopicCache();
      retry();
      setPlatformDefaultStatus(`${activeTitle} is now the platform default illustration.`);
    } catch (error) {
      if (!stillHere()) return;
      setPlatformDefaultStatus(
        error instanceof Error ? error.message : 'Could not update the platform default.',
      );
    } finally {
      setSavingPlatformDefault(false);
    }
  };

  const onGalleryKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (total <= 1 || event.key !== ' ') return;
    if (isTransportSpaceActivator(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    togglePaused();
  };

  const pinButtonLabel = !canMark
    ? needsSignIn
      ? 'Sign in to pin default scene'
      : 'Get Pro to pin default scene'
    : isActivePinned
      ? 'Unpin default scene'
      : 'Pin as default scene';

  if (frameCount === 0) return null;

  return (
    <section
      ref={rootRef}
      className="illustration-photo-gallery illustration-photo-gallery--scene-book nowheel nodrag"
      data-illustration-photo-gallery=""
      data-scene-book-gallery=""
      data-scene-gallery-playing={playing ? '' : undefined}
      data-scene-gallery-advancing={advancing ? '' : undefined}
      data-scene-gallery-pinned={defaultPinned ? '' : undefined}
      data-scene-entry-id={entry?.problem.id ?? sceneEntryIdForItem(item)}
      tabIndex={0}
      aria-label={`${item.title} Scene Book illustration gallery`}
      aria-roledescription="gallery"
      aria-keyshortcuts={total > 1 ? 'Space' : undefined}
      aria-busy={loading || undefined}
      onKeyDown={onGalleryKeyDown}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') setHoverHeld(true);
      }}
      onPointerLeave={() => setHoverHeld(false)}
      onPointerDownCapture={(event) => {
        if (event.button !== 0 || !rootRef.current?.contains(event.target as Node)) return;
        rootRef.current?.focus({ preventScroll: true });
      }}
    >
      <figure
        className="illustration-photo-gallery__scene-photo"
        aria-label={`Illustration ${activeIndex + 1} of ${total}: ${activeTitle}`}
      >
        <OperatorContentInfoButton
          title={activeTitle}
          recordKey={`${problemId}:${activeSceneId}:${sampleSrc ?? ''}`}
          rows={operatorRows}
          load={() => loadIllustrationMetadata(problemId, activeSceneId, sampleSrc)}
          className="illustration-photo-gallery__operator-info"
        />
        {canManagePlatformDefault && entry && !activeSceneLocked ? (
          <button
            tabIndex={activeIsPlatformDefault || savingPlatformDefault ? -1 : 0}
            type="button"
            className="illustration-photo-gallery__platform-default nowheel nodrag"
            aria-label={
              activeIsPlatformDefault
                ? `${activeTitle} is the platform default illustration`
                : `Set ${activeTitle} as platform default illustration`
            }
            aria-pressed={activeIsPlatformDefault}
            disabled={activeIsPlatformDefault || savingPlatformDefault}
            onClick={() => void handleSetPlatformDefault()}
          >
            {savingPlatformDefault ? 'Saving…' : 'Default'}
          </button>
        ) : null}
        <div className="illustration-photo-gallery__scene-stage">
          <div className="illustration-photo-gallery__scene-frame">
            {!sample && !memory && loading ? (
              <span
                className="illustration-photo-gallery__scene-art illustration-photo-gallery__scene-art--loading"
                aria-hidden="true"
              />
            ) : !sample ? (
              <FrontSceneArtwork item={item} input={input} memory={memory} />
            ) : sceneLocked(sample) ? (
              <LockedSceneFrame sample={sample} index={activeIndex} />
            ) : (
              <SceneArtworkFrame sample={sample} />
            )}
          </div>
          {total > 1 ? (
            <>
              <button
                tabIndex={0}
                type="button"
                className="illustration-photo-gallery__scene-nav illustration-photo-gallery__scene-nav--previous nowheel nodrag"
                aria-label="Previous illustration"
                disabled={activeIndex === 0}
                onClick={() => select(activeIndex - 1)}
              >
                <ChevronLeftIcon aria-hidden="true" />
              </button>
              <button
                tabIndex={0}
                type="button"
                className="illustration-photo-gallery__scene-nav illustration-photo-gallery__scene-nav--next nowheel nodrag"
                aria-label="Next illustration"
                disabled={activeIndex === total - 1}
                onClick={() => select(activeIndex + 1)}
              >
                <ChevronRightIcon aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
        <div className="illustration-photo-gallery__scene-footer">
          <span className="illustration-photo-gallery__scene-controls">
            {!activeSceneLocked ? (
              <button
                tabIndex={0}
                type="button"
                className="illustration-photo-gallery__scene-pin nowheel nodrag"
                aria-label={pinButtonLabel}
                aria-pressed={canMark ? isActivePinned : undefined}
                title={pinButtonLabel}
                data-tip={pinButtonLabel}
                data-pro-gated={!canMark ? '' : undefined}
                onClick={handleTogglePinDefault}
              >
                <ProLockGlyph locked={!canMark && !pending}>
                  <ScenePinGlyph active={canMark && isActivePinned} />
                </ProLockGlyph>
                <span className="illustration-photo-gallery__scene-pin-word">
                  {isActivePinned ? 'Pinned' : 'Pin'}
                </span>
              </button>
            ) : null}
            {total > 1 ? (
              <button
                tabIndex={0}
                ref={showAllButtonRef}
                type="button"
                className="illustration-photo-gallery__scene-overview-trigger nowheel nodrag"
                aria-label={`Show all ${total} illustrations`}
                aria-haspopup="dialog"
                aria-expanded={showAll}
                aria-controls={showAll ? overviewId : undefined}
                title="Show all illustrations"
                onClick={() => {
                  resetAutoplay();
                  setShowAll(true);
                }}
              >
                <ImagesIcon aria-hidden="true" />
              </button>
            ) : null}
            <span className="illustration-photo-gallery__scene-count">
              {activeIndex + 1} / {total}
            </span>
          </span>
          {!activeSceneLocked && reactionEntityId ? (
            <ContentReactionBar
              entityType="scene"
              entityId={reactionEntityId}
              seedCounts={sample?.reactionCounts}
              variant="scene"
              label="React to this scene"
            />
          ) : null}
          <figcaption
            className="illustration-photo-gallery__scene-caption"
            aria-live={advancing ? 'off' : 'polite'}
            aria-atomic="true"
          >
            <strong>{activeTitle}</strong>
          </figcaption>
        </div>
      </figure>
      {platformDefaultStatus && canManagePlatformDefault ? (
        <p className="illustration-photo-gallery__platform-default-status" role="status">
          {platformDefaultStatus}
        </p>
      ) : null}
      {error ? (
        <div className="illustration-photo-gallery__scene-error" role="status">
          <span>Additional Scene Book illustrations are temporarily unavailable.</span>
          <button tabIndex={0} type="button" onClick={retry}>
            <RefreshCwIcon aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}
      {showAll && total > 1 && typeof document !== 'undefined'
        ? createPortal(
            <div className="illustration-photo-gallery__overview">
              <button
                type="button"
                className="illustration-photo-gallery__overview-backdrop"
                tabIndex={-1}
                aria-hidden="true"
                onClick={closeOverview}
              />
              <div
                id={overviewId}
                className="illustration-photo-gallery__overview-panel"
                role="dialog"
                aria-modal="true"
                aria-label={`All illustrations for ${item.title}`}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation();
                    closeOverview();
                  } else if (event.key === 'Tab') {
                    const target = tabWrapTarget(
                      listFocusables(event.currentTarget),
                      document.activeElement,
                      event.shiftKey,
                    );
                    if (target) {
                      event.preventDefault();
                      target.focus();
                    }
                  }
                }}
              >
                <div className="illustration-photo-gallery__overview-header">
                  <h2>{item.title} illustrations</h2>
                  <button
                    tabIndex={0}
                    ref={closeOverviewRef}
                    type="button"
                    aria-label="Close all illustrations"
                    onClick={closeOverview}
                  >
                    <XIcon aria-hidden="true" />
                  </button>
                </div>
                <div className="illustration-photo-gallery__overview-grid">
                  {Array.from({ length: frameCount }, (_, position) => {
                    const scene =
                      position >= frontOffset ? samples[position - frontOffset] : undefined;
                    const locked = scene ? sceneLocked(scene) : false;
                    const title = scene?.title ?? frontTitle;
                    return (
                      <button
                        tabIndex={0}
                        key={scene?.id ?? FRONT_SCENE_ID}
                        type="button"
                        className="illustration-photo-gallery__overview-card"
                        aria-label={`Show illustration ${position + 1}: ${title}${locked ? ' (locked)' : ''}`}
                        aria-current={position === activeIndex ? 'true' : undefined}
                        onClick={() => {
                          select(position);
                          closeOverview();
                        }}
                      >
                        <span className="illustration-photo-gallery__overview-art">
                          {locked ? (
                            <span className="illustration-photo-gallery__overview-locked">
                              <LockIcon aria-hidden="true" /> Locked
                            </span>
                          ) : scene ? (
                            <SceneArtworkFrame sample={scene} />
                          ) : (
                            <FrontSceneArtwork item={item} input={input} memory={memory} />
                          )}
                        </span>
                        <span className="illustration-photo-gallery__overview-label">
                          <span>
                            {position + 1} / {frameCount}
                          </span>
                          <strong>{title}</strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}

/** One front scene followed by any gated Scene Book art. */
export function IllustrationPhotoGallery({
  item,
  input,
  memory,
}: {
  item: Item;
  input: unknown;
  memory?: ProblemStudioMemory;
}) {
  const { entry, loading, error, retry } = useProblemSceneEntry(item);
  return (
    <SceneIllustrationGallery
      entry={entry}
      item={item}
      input={input}
      memory={memory}
      loading={loading}
      error={error}
      retry={retry}
    />
  );
}

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { ChevronLeftIcon, ChevronRightIcon, ImagesIcon, RefreshCwIcon } from 'lucide-react';
import {
  adminEmailAllowedForProfile,
  profileCanAccessModule,
  resolveAdminRole,
} from '@linearbits/shared/permissions';
import type { Item } from '@/content';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  clearSceneTopicCache,
  sortSceneSamplesByReactions,
} from '@/surfaces/learning/learn/scenes/sceneBookApi';
import { sceneLocked } from '@/surfaces/learning/learn/scenes/sceneLock';
import { hasFrontIllustration, isRemovedSceneSample } from '@/content/removedIllustrations';
import type { SceneBookEntry } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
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
import {
  FrontSceneArtwork,
  LockedSceneFrame,
  SceneArtworkFrame,
  SceneOverviewDialog,
  ScenePinGlyph,
  firstDrawnPlateIndex,
  sceneEntryIdForItem,
  useProblemSceneEntry,
  useSceneGalleryAutoplay,
} from './sceneGalleryParts';
import type { ProblemStudioMemory } from './problemStudioMemory';
import { useStepGallery } from './useStepGallery';
import './problem-illustration.css';
import './illustration-photo-gallery.css';

/** Dwell time on each Scene Book plate before the gallery advances. */
export const SCENE_ILLUSTRATION_AUTOPLAY_MS = 4000;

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
  const runtime = useAppRuntime();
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
    SCENE_ILLUSTRATION_AUTOPLAY_MS,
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
        if (result.ok) clearSceneTopicCache(runtime);
        return;
      }
      if (!result.ok) {
        if (result.status === 409) {
          setSavedPlatformDefault(null);
          clearSceneTopicCache(runtime);
          retry();
          throw new Error('The illustration changed elsewhere. Reload and try again.');
        }
        throw new Error(result.error);
      }
      keepSlideForDefault.current = activeSceneId;
      setSavedPlatformDefault({ problemId, sceneId: activeSceneId });
      clearSceneTopicCache(runtime);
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
      {showAll && total > 1 ? (
        <SceneOverviewDialog
          overviewId={overviewId}
          closeOverviewRef={closeOverviewRef}
          item={item}
          input={input}
          memory={memory}
          frameCount={frameCount}
          frontOffset={frontOffset}
          frontTitle={frontTitle}
          samples={samples}
          activeIndex={activeIndex}
          onSelect={select}
          onClose={closeOverview}
        />
      ) : null}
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

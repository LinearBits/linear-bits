import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { lazy, Suspense, useCallback, useEffect, useState, type RefObject } from 'react';
import { LockIcon, XIcon } from 'lucide-react';
import { createPortal } from 'react-dom';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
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
import { resolveSceneBookProblemId } from '@/surfaces/learning/learn/scenes/sceneBookIndex';
import { sceneLocked, spentSceneFrameLabel } from '@/surfaces/learning/learn/scenes/sceneLock';
import type { SceneBookEntry, SceneSample } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
import { FRONT_SCENE_ID } from '@/store/persistence/scenePreferences';
import { ProblemIllustration } from './ProblemIllustration';
import { ProblemMemoryVisual } from './ProblemMemoryVisual';
import type { ProblemStudioMemory } from './problemStudioMemory';

export function ScenePinGlyph({ active }: { active: boolean }) {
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

export function useSceneGalleryAutoplay(
  rootRef: RefObject<HTMLElement | null>,
  mounted: boolean,
  total: number,
  index: number,
  setIndex: (next: number) => void,
  intervalMs: number,
): {
  playing: boolean;
  advancing: boolean;
  setHoverHeld: (held: boolean) => void;
  togglePaused: () => void;
  resetAutoplay: () => void;
} {
  const pageVisible = usePageVisible();
  const inView = useMostlyOnScreen(rootRef, mounted);
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const [hoverHeld, setHoverHeld] = useState(false);
  const wantsPlay = userPaused === false;
  const playing = total > 1 && pageVisible && inView && wantsPlay;
  const advancing = playing && !hoverHeld;

  useEffect(() => {
    if (!advancing) return;
    const id = window.setInterval(() => {
      setIndex((index + 1) % total);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [index, advancing, intervalMs, setIndex, total]);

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

export function sceneEntryIdForItem(item: Item): string | undefined {
  return resolveSceneBookProblemId(item.id) ?? resolveSceneBookProblemId(item.pluginId);
}

function sceneBookEntryQuery(
  entryId: string,
  runtime: AppRuntime,
): AccountQuery<SceneBookEntry | null> {
  return accountQuery(['learning', 'scene-book-entry', entryId], () =>
    import('@/surfaces/learning/learn/scenes/sceneRecallLoader').then(({ loadSceneBookEntry }) =>
      loadSceneBookEntry(entryId, runtime),
    ),
  );
}

export function useProblemSceneEntry(item: Item): {
  entry: SceneBookEntry | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
} {
  const runtime = useAppRuntime();
  const scenesEnabled = useFeatureFlag('scenes');
  const authReady = useAuthOptional()?.loading !== true;
  const entryId = sceneEntryIdForItem(item);
  const query = scenesEnabled && entryId ? sceneBookEntryQuery(entryId, runtime) : null;
  const read = useAccountQuery(query, { enabled: authReady });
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

export function SceneArtworkFrame({ sample }: { sample: SceneSample }) {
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

export function LockedSceneFrame({ sample, index }: { sample: SceneSample; index: number }) {
  const { ask, offer, planLabel, prompt, reloadWallet } = useUnlockPrompt();
  const entitlements = useOptionalEntitlements();
  const planStillUnread = planPayloadUnread(entitlements) && offer.signedIn;
  const planUnread = entitlements?.meError === true && offer.signedIn;
  const staff = useStaffAccess();
  if (staff) return <SceneArtworkFrame sample={sample} />;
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

export function firstDrawnPlateIndex(samples: readonly SceneSample[], frontOffset: number): number {
  const unlocked = samples.findIndex(
    (sample) => sample.art.kind === 'drawn' && !sceneLocked(sample),
  );
  if (unlocked >= 0) return unlocked + frontOffset;
  const anyDrawn = samples.findIndex((sample) => sample.art.kind === 'drawn');
  return anyDrawn >= 0 ? anyDrawn + frontOffset : 0;
}

export function FrontSceneArtwork({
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

export function SceneOverviewDialog({
  overviewId,
  closeOverviewRef,
  item,
  input,
  memory,
  frameCount,
  frontOffset,
  frontTitle,
  samples,
  activeIndex,
  onSelect,
  onClose,
}: {
  overviewId: string;
  closeOverviewRef: RefObject<HTMLButtonElement | null>;
  item: Item;
  input: unknown;
  memory: ProblemStudioMemory | undefined;
  frameCount: number;
  frontOffset: number;
  frontTitle: string;
  samples: readonly SceneSample[];
  activeIndex: number;
  onSelect: (position: number) => void;
  onClose: () => void;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="illustration-photo-gallery__overview">
      <button
        type="button"
        className="illustration-photo-gallery__overview-backdrop"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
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
            onClose();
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
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </button>
        </div>
        <div className="illustration-photo-gallery__overview-grid">
          {Array.from({ length: frameCount }, (_, position) => {
            const scene = position >= frontOffset ? samples[position - frontOffset] : undefined;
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
                  onSelect(position);
                  onClose();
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
  );
}

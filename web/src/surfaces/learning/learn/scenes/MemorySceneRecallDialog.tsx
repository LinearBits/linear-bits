import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Btn } from '@linearbits/sdk/ui';
import {
  BrainIcon,
  CheckIcon,
  ImageIcon,
  ImagesIcon,
  LockIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { chooseSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { useUnlockOffer } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
import { sceneLocked } from './sceneLock';
import { lockedSampleLabel, useLockedSampleHold } from './useLockedSampleHold';
import type { SceneBookEntry, SceneSample } from './sceneBookTypes';
import { LazySceneArtwork, selectedSample } from './MemoryScenePeek';

/**
 * The room dialog shell (~50 KiB raw plus its stylesheet) is only reachable once
 * a learner opens a scene. Every host that places this button — the Learn
 * library renders one per card — used to download it on mount for a dialog most
 * visits never open.
 */
const MemoryRoomDialogShell = lazy(() =>
  import('@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell').then((module) => ({
    default: module.MemoryRoomDialogShell,
  })),
);

/**
 * The motif table is ~450 entries and this module rides in the browse and
 * problem chunks, so the tokens load with the scene rather than with the app.
 */
const LazyMotifChips = lazy(() =>
  import('./sceneMotifs').then((module) => ({
    default: ({ motifIds }: { motifIds: readonly (keyof typeof module.SCENE_MOTIFS)[] }) => (
      <>
        {motifIds.map((motifId) => {
          const token = (module.SCENE_MOTIFS[motifId] as { token: string } | undefined)?.token;
          return token ? <span key={motifId}>{token}</span> : null;
        })}
      </>
    ),
  })),
);

function RecallNotes({ problem }: { problem: SceneBookEntry['problem'] }) {
  const [practice, setPractice] = useState(false);
  const [revealed, setRevealed] = useState(0);
  const steps = practice ? problem.steps.slice(0, revealed) : problem.steps;
  const complete = steps.length === problem.steps.length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          size="sm"
          aria-pressed={practice}
          onClick={() => {
            setPractice(!practice);
            setRevealed(0);
          }}
        >
          Practice recall
        </Btn>
        {practice && (
          <>
            <span role="status" className="text-xs text-ink2">
              {revealed} / {problem.steps.length}
            </span>
            <Btn size="sm" onClick={() => setRevealed(complete ? 0 : revealed + 1)}>
              {complete ? 'Hide steps' : 'Reveal next step'}
            </Btn>
          </>
        )}
      </div>
      {complete && (
        <p className="msr-dialog__mnemonic">
          <strong>{problem.mnemonic}</strong>
          <span>
            {problem.timeComplexity} time · {problem.spaceComplexity} space
          </span>
        </p>
      )}
      <ol className="msr-dialog__steps">
        {steps.map((step, index) => (
          <li key={`${index}:${step}`}>{step}</li>
        ))}
      </ol>
      {complete && (
        <p className="msr-dialog__trap">
          <strong className="msr-dialog__chrome-icon" title="Trap">
            <TriangleAlertIcon aria-hidden="true" />
            <span className="sr-only">Trap</span>
          </strong>{' '}
          {problem.pitfall}
        </p>
      )}
    </>
  );
}

export function RecallDialog({
  entry,
  problemId,
  problemTitle,
  allowed,
  onClose,
}: {
  entry: SceneBookEntry | null | undefined;
  problemId: string;
  problemTitle: string;
  allowed: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const { promptLockedAccess, reloadWallet } = useLockedAccessPrompt();
  const { canSave } = usePersonalizationAccess();
  // A scene belongs to its PROBLEM — one `problem_unlock` opens the problem and
  // every plate on it — so a reader whose allowance covers that is offered the
  // spend, not a subscription they do not need.
  const tokenTargetId = useProblemTokenAccess().targetIdFor(problemId);
  const offer = useUnlockOffer(
    tokenTargetId
      ? {
          action: TOKEN_ACTION_PROBLEM_UNLOCK,
          targetKind: TOKEN_TARGET_PROBLEM,
          targetId: tokenTargetId,
        }
      : null,
  );
  const { hold, resolveHold } = useLockedSampleHold(offer, reloadWallet);
  const [activeId, setActiveId] = useState<string | undefined>(() =>
    entry ? selectedSample(entry, canSave)?.id : undefined,
  );

  // Entry resolves after open (volume chunk). Seed from the learner's choice once.
  useEffect(() => {
    if (!entry || activeId) return;
    setActiveId(selectedSample(entry, canSave)?.id);
  }, [entry, activeId, canSave]);

  const sample = entry
    ? (entry.samples.find((candidate) => candidate.id === activeId) ??
      selectedSample(entry, canSave))
    : undefined;

  const selectSample = (candidate: SceneSample) => {
    if (!entry) return;
    if (sceneLocked(candidate)) {
      if (resolveHold()) return;
      promptLockedAccess({
        reason: offer.ask,
        feature: candidate.title,
        source: 'locked-scene-sample',
        ...(offer.ask === 'token' && offer.target ? { token: offer.target } : {}),
      });
      return;
    }
    setActiveId(candidate.id);
    chooseSceneChoice(entry.problem.id, candidate.id, canSave);
  };

  // A withheld spread keeps the neutral header so locked-plate titles do not
  // look like an open scene.
  const shown = allowed ? entry : undefined;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (shown?.accent) panel.dataset.sceneAccent = shown.accent;
    else delete panel.dataset.sceneAccent;
  }, [shown?.accent]);

  return (
    <MemoryRoomDialogShell
      open
      onClose={onClose}
      panelRef={panelRef}
      variant="dialog"
      mode="modal"
      labelledBy={titleId}
      closeLabel="Close memory scene"
      scrimTestId="memory-scene-dialog"
      className="msr-dialog"
      header={
        <div
          className="msr-dialog__header"
          style={{ padding: 0, border: 0, background: 'transparent' }}
        >
          <span className="msr-dialog__mark" aria-hidden="true">
            <BrainIcon />
          </span>
          <div className="msr-dialog__identity">
            <small>{shown?.eyebrow ?? 'Memory scene'}</small>
            <h2 id={titleId}>{shown?.problem.title ?? problemTitle}</h2>
          </div>
          {shown ? <span className="msr-dialog__method">{shown.method}</span> : null}
        </div>
      }
    >
      {!allowed ? (
        <div className="msr-dialog__gate">
          <p className="msr-peek__locked">This scene could not be loaded.</p>
        </div>
      ) : entry === undefined ? (
        <div className="msr-dialog__body msr-dialog__body--loading" aria-busy="true">
          <span />
          <span />
          <span />
        </div>
      ) : entry === null ? (
        <div className="msr-dialog__body">
          <p className="msr-dialog__story">This scene could not be loaded.</p>
        </div>
      ) : !sample ? (
        <div className="msr-dialog__body msr-dialog__body--notes">
          <div className="msr-dialog__copy">
            <RecallNotes key={entry.problem.id} problem={entry.problem} />
          </div>
        </div>
      ) : (
        <div className="msr-dialog__body">
          {/*
          Same art-rail markup/classes as SceneLeaf. Book paper + accent
          tokens are provided by `.msr-dialog__art-context` so the plate
          matches the book without nesting a fake book shell.
        */}
          <aside
            className="msr-dialog__art-context scene-book__art-rail"
            data-scene-accent={entry.accent}
          >
            <figure className="scene-book__plate">
              <div className="scene-book__hero">
                <Suspense fallback={null}>
                  <LazySceneArtwork sample={sample} />
                </Suspense>
              </div>
              <figcaption className="scene-book__plate-caption" aria-live="polite">
                <span className="msr-dialog__chrome-icon" title="Selected scene">
                  <ImageIcon aria-hidden="true" />
                  <span className="sr-only">Selected scene</span>
                </span>
                <strong>{sample.title}</strong>
                <small>{sample.trigger}</small>
              </figcaption>
            </figure>

            <div className="scene-book__sample-picker">
              <div className="scene-book__sample-label">
                <span className="msr-dialog__chrome-icon" title="Choose your memory scene">
                  <ImagesIcon aria-hidden="true" />
                  <span className="sr-only">Choose your memory scene</span>
                </span>
                <small aria-label={countLabel(entry.samples.length, 'sample')}>
                  {entry.samples.length}
                </small>
              </div>
              <div className="scene-book__samples">
                {entry.samples.map((candidate) => {
                  const active = candidate.id === sample.id;
                  const locked = sceneLocked(candidate);
                  return (
                    <button
                      tabIndex={0}
                      key={candidate.id}
                      type="button"
                      className="scene-book__sample"
                      data-locked={locked ? '' : undefined}
                      aria-pressed={locked ? undefined : active}
                      aria-label={
                        locked
                          ? lockedSampleLabel(candidate.title, hold, offer)
                          : `Choose ${candidate.title} for ${entry.problem.title}`
                      }
                      onClick={() => selectSample(candidate)}
                    >
                      <Suspense fallback={null}>
                        <LazySceneArtwork sample={candidate} className="scene-book__art--thumb" />
                      </Suspense>
                      <span>{candidate.title}</span>
                      {locked ? (
                        <LockIcon aria-hidden="true" />
                      ) : active ? (
                        <CheckIcon aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <SaveToAccountHint source="scene-default" what="your default scene" />
            </div>
          </aside>

          <div className="msr-dialog__copy">
            <p className="msr-dialog__story">{sample.story}</p>

            <RecallNotes key={sample.id} problem={entry.problem} />

            <div className="msr-dialog__motifs" aria-label="Reusable scene code">
              <Suspense fallback={null}>
                <LazyMotifChips motifIds={entry.requiredMotifIds} />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </MemoryRoomDialogShell>
  );
}

import { useId, type CSSProperties } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { Check, ExternalLink, Lock, Scroll } from 'lucide-react';
import { AddToBoardButton } from '@/shell/chrome/AddToBoardButton';
import { LockedSection } from '@/surfaces/learning/learn/premium/lockedAffordances';
import { useUnlockPrompt } from '@/surfaces/learning/learn/premium/unlockPrompt';
import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import { chooseSceneChoice, useSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { SceneArtwork } from './sceneArtwork';
import { openingScene, readableScenes, sceneLocked } from './sceneLock';
import { lockedSampleLabel, useLockedSampleHold } from './useLockedSampleHold';
import type { SceneBookEntry } from './sceneBookTypes';
import { SCENE_MOTIFS, type SceneMotifId } from './sceneMotifs';

export function SceneLeaf({
  entry,
  notesRolled,
  onToggleNotes,
}: {
  entry: SceneBookEntry;
  notesRolled: boolean;
  onToggleNotes: () => void;
}) {
  const { problem } = entry;
  const { canSave } = usePersonalizationAccess();
  // Read per leaf so a pick (or another tab's write) re-renders only the leaf
  // whose choice changed, not the whole book.
  const selectedId = useSceneChoice(problem.id, canSave);
  const selected = entry.samples.length > 0 ? openingScene(entry, selectedId) : undefined;
  const sheetId = useId();
  const { prompt, offer, reloadWallet } = useUnlockPrompt();
  const { hold, resolveHold } = useLockedSampleHold(offer, reloadWallet);
  // openingScene prefers a readable plate. A locked landing is leftover
  // redaction, not the live Scene Book allowance.
  const selectedLocked = sceneLocked(selected);
  const lockedCount = entry.samples.length - readableScenes(entry).length;
  const rolled = Boolean(selected) && notesRolled;

  return (
    <article
      className="scene-book__leaf-content"
      data-scene-accent={entry.accent}
      data-scene-motifs={selected?.motifIds.join(' ') ?? ''}
    >
      <header className="scene-book__problem-heading">
        <div>
          <span className="scene-book__eyebrow">{entry.eyebrow}</span>
          <h2>{problem.title}</h2>
        </div>
        <span className="inline-flex shrink-0 items-start gap-1.5">
          <span className="scene-book__method">{entry.method}</span>
          <AddToBoardButton
            compact
            entity={{ kind: 'app', type: 'scene', id: problem.id, title: problem.title }}
          />
        </span>
      </header>

      <div
        className="scene-book__columns"
        data-notes-rolled={rolled ? '' : undefined}
        data-no-illustration={!selected ? '' : undefined}
      >
        <div className="scene-book__notes" data-rolled={rolled ? '' : undefined}>
          {selected ? (
            <button
              type="button"
              className="scene-book__roll-toggle"
              aria-expanded={!notesRolled}
              aria-controls={sheetId}
              onClick={onToggleNotes}
            >
              <span className="scene-book__roll-cap" aria-hidden="true" />
              <span className="scene-book__roll-label">
                <Scroll aria-hidden="true" />
                {notesRolled ? 'Unroll the notes' : 'Roll up the notes'}
              </span>
              <span className="scene-book__roll-hint" aria-hidden="true">
                {notesRolled ? 'story · code · steps · trap' : 'let the scene lead'}
              </span>
              <span className="scene-book__roll-cap" aria-hidden="true" />
            </button>
          ) : null}
          <div className="scene-book__roll">
            {/*
              The sheet gets a per-problem view-transition-name so supporting
              browsers roll it away (see the `scene-roll-sheet` keyframes) while
              the plate morphs to full width; everywhere else the grid-row
              transition on `.scene-book__roll` carries the same motion.
            */}
            <div
              className="scene-book__roll-sheet"
              id={sheetId}
              style={
                {
                  viewTransitionName: `sn-${problem.id}`,
                  viewTransitionClass: 'scene-roll-sheet',
                } as CSSProperties
              }
            >
              <div className="scene-book__data">
                {/* A drop cap only reads as one on prose; `[1,3] and [2,6] fuse…` would set
                    the bracket and the first digit at 1.6em and leave the rest at body size. */}
                {!selected ? null : selectedLocked ? (
                  <LockedSection
                    title={`“${selected.title}” is a locked scene`}
                    description="This plate could not be opened. Reload the book or try another scene."
                    source="locked-scene-leaf"
                  />
                ) : (
                  <p
                    className="scene-book__story"
                    data-drop-cap={/^\p{Lu}/u.test(selected.story) ? '' : undefined}
                  >
                    {selected.story}
                  </p>
                )}

                {/*
                  The notes are the worked method, and the server withholds
                  them wholesale for a reader with no readable plate — the
                  fields arrive empty, so this renders the ask rather than a
                  page of empty headings.
                */}
                {problem.locked ? (
                  <LockedSection
                    title="The method notes"
                    description="The invariant, the recall sequence, the trap and the edge cases for this problem."
                    source="locked-scene-notes"
                  />
                ) : (
                  <>
                    <div
                      className="scene-book__motif-ledger"
                      aria-label={`${problem.title} visual pattern key`}
                    >
                      <span className="scene-book__motif-heading">Reusable scene code</span>
                      <div className="scene-book__motifs">
                        {entry.requiredMotifIds.map((motifId) => {
                          // Server-shipped ids: a motif newer than this bundle must not blank the book.
                          const motif: (typeof SCENE_MOTIFS)[SceneMotifId] | undefined =
                            SCENE_MOTIFS[motifId];
                          if (!motif) return null;
                          return (
                            <span key={motifId} className="scene-book__motif">
                              <strong>{motif.token}</strong>
                              <small>{motif.meaning}</small>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <p className="scene-book__invariant">
                      <strong>Holds throughout</strong> {problem.invariant}
                    </p>

                    <div
                      className="scene-book__recall-strip"
                      aria-label={`${problem.title} recall sequence`}
                    >
                      {problem.steps.map((step, index) => (
                        <div key={`${index}:${step}`} className="scene-book__recall-step">
                          <span>{index + 1}</span>
                          <p>{step}</p>
                        </div>
                      ))}
                    </div>

                    {/* A picture teaches the algorithm; these two lines carry what the picture cannot. */}
                    <div className="scene-book__guards">
                      <p className="scene-book__trap">
                        <strong>Trap</strong> {problem.pitfall}
                      </p>
                      {problem.edgeCases.length ? (
                        <details className="scene-book__edges">
                          <summary>{countLabel(problem.edgeCases.length, 'edge case')}</summary>
                          <ul>
                            {problem.edgeCases.map((edgeCase, index) => (
                              <li key={`${index}:${edgeCase}`}>{edgeCase}</li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {selected ? (
          <aside className="scene-book__art-rail">
            <figure
              className="scene-book__plate"
              style={{ viewTransitionName: `sp-${problem.id}` } as CSSProperties}
            >
              <div className="scene-book__hero">
                <SceneArtwork sample={selected} />
              </div>
              <figcaption className="scene-book__plate-caption">
                <span>{selectedLocked ? 'Locked scene' : 'Selected scene'}</span>
                <strong>{selected.title}</strong>
                <small>{selected.trigger}</small>
              </figcaption>
            </figure>

            <div className="scene-book__sample-picker">
              <div className="scene-book__sample-label">
                <span>Choose your memory scene</span>
                {/*
                The real arity, locked plates included. Counting only what this
                reader can open would hide that the others exist, which is the
                one thing the tier is there to avoid.
              */}
                <small>
                  {countLabel(entry.samples.length, 'sample')}
                  {lockedCount ? ` · ${lockedCount} locked` : ''}
                </small>
              </div>
              <div className="scene-book__samples">
                {entry.samples.map((sample) => {
                  const active = sample.id === selected.id;
                  const locked = sceneLocked(sample);
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      className="scene-book__sample"
                      data-locked={locked ? '' : undefined}
                      aria-pressed={locked ? undefined : active}
                      aria-label={
                        locked
                          ? lockedSampleLabel(sample.title, hold, offer)
                          : `Choose ${sample.title} for ${problem.title}`
                      }
                      onClick={() => {
                        if (!locked) {
                          chooseSceneChoice(problem.id, sample.id, canSave);
                          return;
                        }
                        if (resolveHold()) return;
                        prompt({ source: 'locked-scene-sample', featureLabel: sample.title });
                      }}
                    >
                      <SceneArtwork sample={sample} className="scene-book__art--thumb" />
                      <span>{sample.title}</span>
                      {locked ? (
                        <Lock aria-hidden="true" />
                      ) : active ? (
                        <Check aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <SaveToAccountHint source="scene-default" what="your default scene" />
            </div>
          </aside>
        ) : null}
      </div>

      <footer className="scene-book__leaf-footer">
        <div>
          {/* Withheld with the notes; `method` above already names the technique. */}
          <strong>{problem.locked ? entry.method : problem.mnemonic}</strong>
          <span>
            {problem.locked
              ? 'Complexity is part of the method notes'
              : `${problem.timeComplexity} time · ${problem.spaceComplexity} space`}
          </span>
        </div>
        {/*
          A spread keyed by a memory-palace id has no catalog item under that id —
          `studioItemId` is what the catalog can actually resolve, so it wins here.
          The catalog accepts a plugin id too, which is what the older records carry.
          When nothing implements the problem the link is dropped: an unresolvable
          `?item=` opens an unrelated lesson instead of reporting anything.
        */}
        {problem.uncataloged ? null : (
          <a href={buildWorkspaceEntryUrl({ itemId: problem.studioItemId ?? problem.id })}>
            Open problem <ExternalLink aria-hidden="true" />
          </a>
        )}
      </footer>
    </article>
  );
}

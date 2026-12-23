import { useCallback, useEffect, useState } from 'react';
import { ArrowRightIcon, CheckIcon, CircleAlertIcon, EyeIcon } from 'lucide-react';
import type { Rating } from 'ts-fsrs';
import { isInteractiveTarget } from '@/lib/utils/keyboard';
import { scheduleReviewRating } from '@/store/persistence/srs';
import {
  ARRAY_MEMORY_FAMILIES_BY_ID,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import { CanvasIntro, type MemorizeArrayCanvasesProps } from './MemorizeArrayCanvasShared';
import { dueLabel, RATING_BUTTONS } from './memorizeArrayCanvasModel';

export function FlashcardsCanvas(props: MemorizeArrayCanvasesProps) {
  const {
    problems,
    activeProblemId,
    sessionIds,
    solution,
    solutionLoading,
    language,
    onSelectProblem,
    onOpenStudio,
    onRetrySolution,
  } = props;
  const [revealed, setRevealed] = useState(false);
  const [ratedIds, setRatedIds] = useState<Set<ArrayMemoryProblemId>>(() => new Set());
  const problem = problems.find(({ memory }) => memory.id === activeProblemId) ?? problems[0]!;
  const index = Math.max(0, sessionIds.indexOf(problem.memory.id));
  const rated = ratedIds.has(problem.memory.id);

  useEffect(() => setRevealed(false), [problem.memory.id]);

  const rate = useCallback(
    (rating: Rating) => {
      if (!revealed || ratedIds.has(problem.memory.id)) return;
      scheduleReviewRating(problem.memory.id, rating);
      setRatedIds((current) => new Set(current).add(problem.memory.id));
    },
    [problem.memory.id, ratedIds, revealed],
  );

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // A browser chord (Cmd+1 switches tabs) must not write a permanent grade.
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // Space on a focused control is that control's activation, not a reveal.
      if (event.code === 'Space' && isInteractiveTarget(target)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        setRevealed(true);
        return;
      }
      const option = RATING_BUTTONS.find(({ key }) => key === event.key);
      if (option) rate(option.rating);
      if (event.key === 'ArrowRight' && rated) {
        const next = sessionIds[index + 1];
        if (next) onSelectProblem(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, onSelectProblem, rate, rated, sessionIds]);

  const next = sessionIds[index + 1];
  const complete = rated && !next;
  return (
    <div className="memory-canvas memory-canvas--cards">
      <CanvasIntro
        eyebrow="Canvas 03 · spaced recall"
        title="Name the pattern before seeing the recipe"
        description="The order is frozen for this session. Reveal first, then grade once into your shared FSRS deck."
        action={
          <div
            className="memory-session-progress"
            aria-label={`${index + 1} of ${sessionIds.length}`}
          >
            <strong>{index + 1}</strong>
            <span>/ {sessionIds.length}</span>
          </div>
        }
      />
      <div className="memory-flashcard" data-revealed={revealed || undefined}>
        <div className="memory-flashcard__front">
          <div className="memory-flashcard__meta">
            <span>{ARRAY_MEMORY_FAMILIES_BY_ID[problem.memory.family].title}</span>
            <span>{dueLabel(problem.memory.id, props.srsCards)}</span>
          </div>
          <figure className="memory-scene-frame memory-scene-frame--flashcard">
            <MemorySceneSvg problemId={problem.memory.id} emphasis="story" />
            <figcaption>Use the picture to name the invariant before you reveal it.</figcaption>
          </figure>
          <p>Recognition cue</p>
          <h2>{problem.memory.title}</h2>
          <blockquote>{problem.memory.recognitionCue}</blockquote>
          {!revealed ? (
            <button
              tabIndex={0}
              type="button"
              className="memory-primary-action"
              onClick={() => setRevealed(true)}
            >
              <EyeIcon size={17} />
              Reveal answer
              <kbd>Space</kbd>
            </button>
          ) : null}
        </div>

        {revealed ? (
          <div className="memory-flashcard__answer">
            <figure className="memory-scene-frame memory-scene-frame--decoded">
              <MemorySceneSvg problemId={problem.memory.id} emphasis="algorithm" decorative />
              <figcaption>
                <span>Visual decoding</span>
                <strong>{MEMORY_SCENE_VISUALS[problem.memory.id].memoryHook}</strong>
              </figcaption>
            </figure>
            <section>
              <p>Pattern invariant</p>
              <h3>{problem.memory.invariant}</h3>
            </section>
            <section>
              <p>Ordered recipe</p>
              <ol>
                {problem.memory.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
            <div className="memory-flashcard__details">
              <section>
                <p>Complexity</p>
                <strong>
                  {problem.memory.timeComplexity} time · {problem.memory.spaceComplexity} space
                </strong>
              </section>
              <section>
                <p>Pitfall</p>
                <strong>{problem.memory.pitfall}</strong>
              </section>
              <section>
                <p>Edge cases</p>
                <ul>
                  {problem.memory.edgeCases.map((edgeCase) => (
                    <li key={edgeCase}>{edgeCase}</li>
                  ))}
                </ul>
              </section>
              {problem.brief?.cases.length ? (
                <section>
                  <p>Canonical examples</p>
                  <strong>
                    {problem.brief.cases
                      .slice(0, 2)
                      .map(({ label }) => label)
                      .join(' · ')}
                  </strong>
                </section>
              ) : null}
            </div>
            <section className="memory-solution-preview">
              <div>
                <p>Preferred-language solution</p>
                <span>{solution?.code?.lang ?? language}</span>
              </div>
              {solutionLoading ? (
                <div className="memory-loading">Loading only this solution…</div>
              ) : solution?.code ? (
                <pre>
                  <code>{solution.code.text}</code>
                </pre>
              ) : (
                <div className="memory-offline">
                  <CircleAlertIcon size={17} />
                  <span>The memory card is intact; code is temporarily unavailable.</span>
                  <button tabIndex={0} type="button" onClick={onRetrySolution}>
                    Retry
                  </button>
                  <button tabIndex={0} type="button" onClick={onOpenStudio}>
                    Open in Studio
                  </button>
                </div>
              )}
              {solution?.warning ? <small>{solution.warning}</small> : null}
            </section>
          </div>
        ) : null}
      </div>

      <div className="memory-rating" aria-label="Recall rating">
        {RATING_BUTTONS.map(({ rating, label, key, hint }) => (
          <button
            tabIndex={!revealed || rated ? -1 : 0}
            key={label}
            type="button"
            disabled={!revealed || rated}
            data-selected={rated || undefined}
            onClick={() => rate(rating)}
          >
            <kbd>{key}</kbd>
            <strong>{label}</strong>
            <span>{hint}</span>
          </button>
        ))}
      </div>
      {rated ? (
        <div className="memory-next">
          <CheckIcon size={17} />
          <span>{complete ? 'Session complete.' : 'Rating saved to your review deck.'}</span>
          {next ? (
            <button tabIndex={0} type="button" onClick={() => onSelectProblem(next)}>
              Next card <ArrowRightIcon size={15} />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

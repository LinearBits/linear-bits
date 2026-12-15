import { useId, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { distillConciseBullets } from './techPrepModel';

export type TheoryDepthMode = 'concise' | 'deep';

export function TechInterviewQuestion({
  prompt,
  notes,
  depthMode = 'deep',
  inStudyPack,
  onToggleStudyPack,
}: {
  prompt: string;
  notes?: string | undefined;
  depthMode?: TheoryDepthMode;
  inStudyPack?: boolean;
  onToggleStudyPack?: (() => void) | undefined;
}) {
  const id = useId();
  const [answer, setAnswer] = useState('');
  const [overrideMode, setOverrideMode] = useState<TheoryDepthMode | null>(null);

  const effectiveMode = overrideMode ?? depthMode;
  const bullets = distillConciseBullets(notes);

  return (
    <li className="tech-interview-card">
      <span className="tech-interview-card__q" aria-hidden>
        Q
      </span>
      <div className="tech-interview-card__body">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p id={`${id}-prompt`} className="min-w-0 flex-1 font-medium text-ink">
            {prompt}
          </p>
          {onToggleStudyPack ? (
            <button
              type="button"
              onClick={onToggleStudyPack}
              className={`tech-pack-chip ${inStudyPack ? 'is-added' : ''}`}
              aria-pressed={inStudyPack}
              title={inStudyPack ? 'Remove from Study Pack' : 'Add to Study Pack'}
            >
              {inStudyPack ? (
                <Check className="h-3 w-3" aria-hidden />
              ) : (
                <BookmarkPlus className="h-3 w-3" aria-hidden />
              )}
              <span>{inStudyPack ? 'In pack' : '+ Pack'}</span>
            </button>
          ) : null}
        </div>
        <details className="tech-answer-practice">
          <summary>Practice an answer</summary>
          <label className="tech-answer-label" htmlFor={`${id}-answer`}>
            Try your answer
          </label>
          <textarea
            id={`${id}-answer`}
            aria-describedby={`${id}-prompt ${id}-privacy`}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Explain the mechanism, give an example, and name a trade-off…"
            rows={3}
            maxLength={6000}
          />
          <p id={`${id}-privacy`} className="tech-answer-hint">
            Practice notes stay here until you leave this topic.
          </p>
        </details>
        {notes ? (
          <details className="tech-answer-guide">
            <summary>Reveal answer guidance</summary>
            <div className="tech-answer-depth-row">
              <span className="text-2xs uppercase tracking-wide text-ink3">Depth</span>
              <div className="tech-depth-pills" role="group" aria-label="Answer depth">
                <button
                  type="button"
                  className={effectiveMode === 'concise' ? 'is-active' : undefined}
                  aria-pressed={effectiveMode === 'concise'}
                  onClick={() => setOverrideMode('concise')}
                >
                  30s TL;DR
                </button>
                <button
                  type="button"
                  className={effectiveMode === 'deep' ? 'is-active' : undefined}
                  aria-pressed={effectiveMode === 'deep'}
                  onClick={() => setOverrideMode('deep')}
                >
                  Deep dive
                </button>
              </div>
            </div>
            {effectiveMode === 'concise' && bullets.length > 0 ? (
              <ul className="tech-concise-bullets">
                {bullets.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p>{notes}</p>
            )}
            <p className="tech-answer-hint">
              Check your explanation: did you describe why, give a concrete example, and explain
              where it breaks down?
            </p>
          </details>
        ) : null}
      </div>
    </li>
  );
}

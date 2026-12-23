import { useEffect, useState } from 'react';
import { BrainIcon, CheckIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import { scheduleReflectionReview } from '@/store/persistence/srs';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { ProblemNoteField } from './ProblemNoteField';
import {
  CanvasIntro,
  ProblemPicker,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import { teachBackPromptsFor, toggledSet } from './memorizeArrayCanvasModel';

export function TeachBackCanvas(props: MemorizeArrayCanvasesProps) {
  const { problems, activeProblemId, state, onSelectProblem } = props;
  const problem = problems.find(({ memory }) => memory.id === activeProblemId) ?? problems[0]!;
  const note = state.problems[problem.memory.id]?.teachBackNote ?? '';
  const [openChecks, setOpenChecks] = useState<Set<string>>(() => new Set());
  const [rated, setRated] = useState<Set<ArrayMemoryProblemId>>(() => new Set());
  const prompts = teachBackPromptsFor(problem.memory);
  const alreadyRated = rated.has(problem.memory.id);

  useEffect(() => setOpenChecks(new Set()), [problem.memory.id]);

  return (
    <div className="memory-canvas memory-canvas--teach">
      <CanvasIntro
        eyebrow="Canvas 08 · generative explanation"
        title="Teach the solution without borrowing its words"
        description="Answer privately, compare against the checklist, then record one confidence grade in the shared review deck."
        action={
          <ProblemPicker problems={problems} value={problem.memory.id} onChange={onSelectProblem} />
        }
      />
      <div className="memory-teach-layout">
        <section className="memory-teach-prompts">
          {prompts.map((prompt, index) => {
            const open = openChecks.has(prompt.id);
            return (
              <article key={prompt.id}>
                <header>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <p>{prompt.title}</p>
                    <h3>{prompt.prompt}</h3>
                  </div>
                </header>
                <button
                  tabIndex={0}
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenChecks((current) => toggledSet(current, prompt.id))}
                >
                  {open ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                  {open ? 'Hide checklist' : 'Reveal checklist'}
                </button>
                {open ? (
                  <ul>
                    {prompt.checklist.map((item) => (
                      <li key={item}>
                        <CheckIcon size={13} /> {item}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </section>
        <aside className="memory-teach-notebook">
          <div className="memory-teach-notebook__title">
            <BrainIcon size={18} />
            <div>
              <p>Private notebook</p>
              <h2>{problem.memory.title}</h2>
            </div>
          </div>
          <figure className="memory-scene-frame memory-scene-frame--teach">
            <MemorySceneSvg problemId={problem.memory.id} emphasis="story" />
            <figcaption>Use the landmark as your only cue; teach the algorithm aloud.</figcaption>
          </figure>
          <ProblemNoteField
            aria-label="Teach-back notes"
            problemId={problem.memory.id}
            field="teachBackNote"
            stored={note}
            placeholder={`Recognize:\n\nPlan:\n\nProve:\n\nAnalyze:`}
          />
          <section className="memory-confidence">
            <p>Final confidence</p>
            <span>How independently could you rebuild this tomorrow?</span>
            <div>
              {[1, 2, 3, 4, 5].map((confidence) => (
                <button
                  tabIndex={alreadyRated ? -1 : 0}
                  key={confidence}
                  type="button"
                  disabled={alreadyRated}
                  aria-label={`Confidence ${confidence} of 5`}
                  onClick={() => {
                    if (alreadyRated) return;
                    scheduleReflectionReview(problem.memory.id, confidence);
                    setRated((current) => new Set(current).add(problem.memory.id));
                  }}
                >
                  {confidence}
                </button>
              ))}
            </div>
            {alreadyRated ? (
              <small>
                <CheckIcon size={13} /> Confidence saved to FSRS.
              </small>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}

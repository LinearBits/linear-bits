import { useState } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import {
  CanvasIntro,
  ProblemGlyph,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import { CONTRAST_SETS, pitfallMonsterFor } from './memorizeArrayCanvasModel';

export function ContrastsCanvas(props: MemorizeArrayCanvasesProps) {
  const { problems, onSelectProblem, onOpenCanvas } = props;
  const [setIndex, setSetIndex] = useState(0);
  const contrast = CONTRAST_SETS[setIndex] ?? CONTRAST_SETS[0]!;
  const entries = contrast.ids.map((id) => problems.find(({ memory }) => memory.id === id)!);

  return (
    <div className="memory-canvas memory-canvas--contrasts">
      <CanvasIntro
        eyebrow="Canvas 06 · interleaved discrimination"
        title="Practice the fork, not just the recipe"
        description="Closely related problems sit together so the input guarantee selects the technique."
      />
      <div className="memory-contrast-layout">
        <nav className="memory-contrast-sets" aria-label="Contrast sets">
          {CONTRAST_SETS.map((entry, index) => (
            <button
              tabIndex={0}
              key={entry.title}
              type="button"
              data-active={index === setIndex || undefined}
              aria-current={index === setIndex ? 'true' : undefined}
              onClick={() => setSetIndex(index)}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              {entry.title}
            </button>
          ))}
        </nav>
        <section className="memory-contrast-board">
          <header>
            <p>Decision question</p>
            <h2>{contrast.title}</h2>
            <blockquote>{contrast.question}</blockquote>
          </header>
          <div className="memory-contrast-cards">
            {entries.map((problem) => (
              <article key={problem.memory.id}>
                <div className="memory-contrast-card__title">
                  <ProblemGlyph problem={problem} />
                  <h3>{problem.memory.title}</h3>
                </div>
                <div className="memory-contrast-card__scene">
                  <MemorySceneSvg problemId={problem.memory.id} emphasis="algorithm" decorative />
                </div>
                <dl>
                  <div>
                    <dt>Choose it when</dt>
                    <dd>{problem.memory.recognitionCue}</dd>
                  </div>
                  <div>
                    <dt>Invariant</dt>
                    <dd>{problem.memory.invariant}</dd>
                  </div>
                  <div>
                    <dt>Memory hook</dt>
                    <dd>{MEMORY_SCENE_VISUALS[problem.memory.id].memoryHook}</dd>
                  </div>
                  <div>
                    <dt>Trap</dt>
                    <dd>
                      <strong>{pitfallMonsterFor(problem.memory).name}</strong>
                      <span>{pitfallMonsterFor(problem.memory).detail}</span>
                    </dd>
                  </div>
                </dl>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    onSelectProblem(problem.memory.id);
                    onOpenCanvas('flashcards');
                  }}
                >
                  Recall this problem <ArrowRightIcon size={14} />
                </button>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

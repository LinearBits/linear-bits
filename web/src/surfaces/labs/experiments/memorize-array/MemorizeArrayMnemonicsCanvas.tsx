import { useState } from 'react';
import { EyeIcon, EyeOffIcon, LockKeyholeIcon } from 'lucide-react';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  type ArrayMemoryFamilyId,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import { ProblemNoteField } from './ProblemNoteField';
import {
  CanvasIntro,
  ProblemGlyph,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import { toggledSet } from './memorizeArrayCanvasModel';

export function MnemonicsCanvas(props: MemorizeArrayCanvasesProps) {
  const { problems, state, onSelectProblem } = props;
  const [familyId, setFamilyId] = useState<ArrayMemoryFamilyId>('lookup-gate');
  const [revealed, setRevealed] = useState<Set<ArrayMemoryProblemId>>(() => new Set());
  const family = ARRAY_MEMORY_FAMILIES_BY_ID[familyId];
  const familyProblems = problems.filter(({ memory }) => memory.family === familyId);

  return (
    <div className="memory-canvas memory-canvas--mnemonics">
      <CanvasIntro
        eyebrow="Canvas 05 · compressed retrieval hooks"
        title="Turn 29 recipes into small, testable cues"
        description="Family acronyms choose the neighborhood; one vivid hook recalls the invariant inside it."
      />
      <div className="memory-filter" role="group" aria-label="Mnemonic families">
        {ARRAY_MEMORY_FAMILIES.map((entry) => (
          <button
            tabIndex={0}
            key={entry.id}
            type="button"
            data-active={entry.id === familyId || undefined}
            onClick={() => setFamilyId(entry.id)}
          >
            {entry.shortTitle}
          </button>
        ))}
      </div>
      <section className="memory-family-hook">
        <div>
          <p>District compression</p>
          <h2>{family.title}</h2>
        </div>
        <blockquote>{family.mnemonic}</blockquote>
      </section>
      <div className="memory-mnemonic-grid">
        {familyProblems.map((problem) => {
          const open = revealed.has(problem.memory.id);
          const personal = state.problems[problem.memory.id]?.personalMnemonic ?? '';
          return (
            <article key={problem.memory.id} className="memory-mnemonic-card">
              <button
                tabIndex={0}
                type="button"
                className="memory-mnemonic-card__title"
                onClick={() => onSelectProblem(problem.memory.id)}
              >
                <ProblemGlyph problem={problem} />
                <span>{problem.memory.title}</span>
              </button>
              <div className="memory-mnemonic-card__scene">
                <MemorySceneSvg
                  problemId={problem.memory.id}
                  emphasis={open ? 'algorithm' : 'story'}
                  decorative
                />
              </div>
              <p>{problem.memory.recognitionCue}</p>
              <button
                tabIndex={0}
                type="button"
                className="memory-test-toggle"
                aria-expanded={open}
                onClick={() => setRevealed((current) => toggledSet(current, problem.memory.id))}
              >
                {open ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                {open ? 'Hide hook' : 'Test me'}
              </button>
              <div className="memory-mnemonic-card__answer" aria-hidden={!open}>
                {open ? (
                  <>
                    <strong>{MEMORY_SCENE_VISUALS[problem.memory.id].memoryHook}</strong>
                    <span>{problem.memory.invariant}</span>
                  </>
                ) : (
                  <span>Say the hook and invariant aloud before revealing.</span>
                )}
              </div>
              <label className="memory-private-note memory-private-note--compact">
                <span>
                  <LockKeyholeIcon size={13} /> My hook
                </span>
                <ProblemNoteField
                  inline
                  problemId={problem.memory.id}
                  field="personalMnemonic"
                  stored={personal}
                  placeholder="Your own phrase or image"
                />
              </label>
            </article>
          );
        })}
      </div>
    </div>
  );
}

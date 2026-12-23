import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockKeyholeIcon,
  MapPinnedIcon,
  RouteIcon,
  TargetIcon,
} from 'lucide-react';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  ARRAY_MEMORY_PROBLEMS,
  getArrayMemoryProblemsByFamily,
} from '@/content/memorizeArrayData';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import { ProblemNoteField } from './ProblemNoteField';
import {
  CanvasIntro,
  ProblemGlyph,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import {
  activeRecallQuizFor,
  contrastPropFor,
  edgeCaseDoorsFor,
  mechanismCastFor,
  mechanismSketchFor,
  pitfallMonsterFor,
} from './memorizeArrayCanvasModel';

export function StoryCanvas(props: MemorizeArrayCanvasesProps) {
  const { problems, activeProblemId, state, onSelectProblem } = props;
  const routeRef = useRef<HTMLElement>(null);
  const [mechanismRevealed, setMechanismRevealed] = useState(false);
  const [answersRevealed, setAnswersRevealed] = useState(false);
  const [selfTestFilled, setSelfTestFilled] = useState<{ problemId: string; filled: boolean }>();
  const index = Math.max(
    0,
    ARRAY_MEMORY_PROBLEMS.findIndex(({ id }) => id === activeProblemId),
  );
  const problem = problems[index] ?? problems[0]!;
  const family = ARRAY_MEMORY_FAMILIES_BY_ID[problem.memory.family];
  const scene = MEMORY_SCENE_VISUALS[problem.memory.id];
  const personal = state.problems[problem.memory.id]?.storyAnchor ?? '';
  const selfTest = state.problems[problem.memory.id]?.selfTestResponse ?? '';
  const hasSelfTest =
    selfTestFilled?.problemId === problem.memory.id
      ? selfTestFilled.filled
      : Boolean(selfTest.trim());
  const previous = ARRAY_MEMORY_PROBLEMS[index - 1];
  const next = ARRAY_MEMORY_PROBLEMS[index + 1];
  const cast = mechanismCastFor(problem.memory);
  const pitfall = pitfallMonsterFor(problem.memory);
  const edgeDoors = edgeCaseDoorsFor(problem.memory);
  const contrastProp = contrastPropFor(problem.memory);
  const quiz = activeRecallQuizFor(problem.memory, family);
  const landmark = problem.memory.landmark;

  useEffect(() => {
    routeRef.current
      ?.querySelector<HTMLElement>('[aria-current="step"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [problem.memory.id]);

  useEffect(() => {
    setMechanismRevealed(false);
    setAnswersRevealed(false);
  }, [problem.memory.id]);

  // Editing the self-test re-locks the reveal. The functional update keeps the canvas
  // from re-rendering on keystrokes that do not flip the filled state.
  const onSelfTestDraft = (value: string) => {
    const problemId = problem.memory.id;
    const filled = Boolean(value.trim());
    setSelfTestFilled((current) =>
      current?.problemId === problemId && current.filled === filled
        ? current
        : { problemId, filled },
    );
    setMechanismRevealed(false);
    setAnswersRevealed(false);
  };

  return (
    <div className="memory-canvas memory-canvas--story">
      <CanvasIntro
        eyebrow="Canvas 04 · connected memory palace"
        title="Walk Array City in one continuous route"
        description="Every landmark appears exactly once; each image carries a recognition cue, invariant, or implementation decision."
        action={<span className="memory-story-counter">Stop {index + 1} / 29</span>}
      />
      <div className="memory-story-layout">
        <nav ref={routeRef} className="memory-story-route" aria-label="Array City story stops">
          {ARRAY_MEMORY_FAMILIES.map((district) => (
            <section key={district.id}>
              <h3>{district.title}</h3>
              {getArrayMemoryProblemsByFamily(district.id).map((entry) => (
                <button
                  tabIndex={0}
                  key={entry.id}
                  type="button"
                  data-active={entry.id === problem.memory.id || undefined}
                  aria-current={entry.id === problem.memory.id ? 'step' : undefined}
                  onClick={() => onSelectProblem(entry.id)}
                >
                  <span>{ARRAY_MEMORY_PROBLEMS.findIndex(({ id }) => id === entry.id) + 1}</span>
                  {entry.title}
                </button>
              ))}
            </section>
          ))}
        </nav>
        <article className="memory-story-scene">
          <div className="memory-story-scene__district">
            <MapPinnedIcon size={18} />
            <span>{family.storyLocation}</span>
          </div>
          <div className="memory-story-scene__hero">
            <span>
              <ProblemGlyph problem={problem} />
            </span>
            <div>
              <p>{family.title}</p>
              <h2>{problem.memory.title}</h2>
            </div>
          </div>
          <figure className="memory-scene-frame memory-scene-frame--story">
            <MemorySceneSvg problemId={problem.memory.id} emphasis="story" />
            <figcaption>{scene.memoryHook}</figcaption>
          </figure>
          <section className="memory-story-card memory-story-card--cue">
            <p>Recognition cue</p>
            <h3>{problem.memory.recognitionCue}</h3>
          </section>
          <blockquote>
            <p>{problem.memory.storyBeat}</p>
            <p>{scene.description}</p>
          </blockquote>
          <label className="memory-self-test">
            <span>
              <TargetIcon size={15} /> Self-test blank
            </span>
            <strong>
              {landmark?.selfTestPrompt ?? 'Recognition cue → invariant → first move'}
            </strong>
            <ProblemNoteField
              aria-label="Self-test blank"
              problemId={problem.memory.id}
              field="selfTestResponse"
              stored={selfTest}
              placeholder="Say it first, then leave yourself a short proof cue…"
              onDraftChange={onSelfTestDraft}
            />
          </label>
          {!mechanismRevealed ? (
            <button
              tabIndex={!hasSelfTest ? -1 : 0}
              type="button"
              className="memory-mechanism-toggle"
              disabled={!hasSelfTest}
              onClick={() => setMechanismRevealed(true)}
            >
              <EyeIcon size={16} /> Reveal nested mechanism canvas
            </button>
          ) : (
            <>
              <section className="memory-story-card">
                <p>What the image encodes</p>
                <h3>{problem.memory.storyEncoding}</h3>
                {landmark?.encodingItems ? (
                  <dl className="memory-story-encoding">
                    {landmark.encodingItems.map(({ object, concept }) => (
                      <div key={object}>
                        <dt>{object}</dt>
                        <dd>{concept}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
              <section className="memory-mechanism-canvas" aria-label="Nested mechanism canvas">
                <header>
                  <div>
                    <p>Nested mechanism canvas</p>
                    <h3>Turn the image into code moves</h3>
                  </div>
                  <span>
                    Cost sign · {problem.memory.timeComplexity} time ·{' '}
                    {problem.memory.spaceComplexity} space
                  </span>
                </header>
                <div className="memory-mechanism-canvas__grid">
                  <section>
                    <p>Mechanism cast</p>
                    <ul>
                      {cast.map(({ name, job }) => (
                        <li key={name}>
                          <strong>{name}</strong>
                          <span>{job}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <p>Step theater</p>
                    <ol>
                      {problem.memory.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </section>
                </div>
                <pre aria-label="Mechanism canvas sketch">{mechanismSketchFor(problem.memory)}</pre>
              </section>
              <div className="memory-story-reveal-grid">
                <section className="memory-story-card">
                  <p>Hook</p>
                  <h3>{scene.memoryHook}</h3>
                </section>
                <section className="memory-story-card memory-story-card--pitfall">
                  <p>Pitfall monster</p>
                  <h3>{pitfall.name}</h3>
                  <span>{pitfall.detail}</span>
                </section>
                <section className="memory-story-card">
                  <p>Edge-case doors</p>
                  <ul>
                    {edgeDoors.map((door) => (
                      <li key={door.name}>
                        <strong>{door.name}</strong>
                        <span>{door.detail}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="memory-story-card">
                  <p>Contrast prop</p>
                  <h3>{contrastProp}</h3>
                </section>
              </div>
              <section className="memory-active-recall">
                <header>
                  <div>
                    <p>5-item active-recall quiz</p>
                    <h3>Answer aloud before opening the key</h3>
                  </div>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setAnswersRevealed((visible) => !visible)}
                  >
                    {answersRevealed ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                    {answersRevealed ? 'Hide key' : 'Reveal key'}
                  </button>
                </header>
                <ol aria-label="5-item active-recall quiz">
                  {quiz.map(({ prompt, answer }, quizIndex) => (
                    <li key={prompt}>
                      <strong>{quizIndex + 1}.</strong>
                      <span>{prompt}</span>
                      {answersRevealed ? <small>{answer}</small> : null}
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
          <section className="memory-story-scene__transition">
            <RouteIcon size={18} />
            <div>
              <p>Transition to the next landmark</p>
              <span>{problem.memory.transition}</span>
            </div>
          </section>
          <label className="memory-private-note">
            <span>
              <LockKeyholeIcon size={14} /> My private story anchor
            </span>
            <ProblemNoteField
              problemId={problem.memory.id}
              field="storyAnchor"
              stored={personal}
              placeholder="Add a person, place, joke, or image only you will instantly remember…"
            />
          </label>
          <footer>
            <button
              tabIndex={!previous ? -1 : 0}
              type="button"
              disabled={!previous}
              onClick={() => previous && onSelectProblem(previous.id)}
            >
              <ArrowLeftIcon size={15} /> Previous
            </button>
            <span>{family.mnemonic}</span>
            <button
              tabIndex={!next ? -1 : 0}
              type="button"
              disabled={!next}
              onClick={() => next && onSelectProblem(next.id)}
            >
              Next <ArrowRightIcon size={15} />
            </button>
          </footer>
        </article>
      </div>
    </div>
  );
}

import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import {
  BookOpenCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CircleAlertIcon,
  Code2Icon,
  LockKeyholeIcon,
} from 'lucide-react';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import {
  CanvasIntro,
  ProblemPicker,
  type MemorizeArrayCanvasesProps,
} from './MemorizeArrayCanvasShared';
import { codeGapFor, isStepOrderCorrect, shiftedSteps, swapStep } from './memorizeArrayCanvasModel';

const ReassemblePane = lazy(() =>
  Promise.all([
    import('@linearbits/code-puzzle/ReassemblePane'),
    import('@linearbits/code-puzzle/codeRenderer'),
    import('@/components/code/HighlightedCode'),
  ]).then(([module, renderer, hostCode]) => {
    renderer.setCodePuzzleHighlighter(hostCode.HighlightedCode);
    return { default: module.ReassemblePane };
  }),
);

export function RebuildCanvas(props: MemorizeArrayCanvasesProps) {
  const {
    problems,
    activeProblemId,
    solution,
    solutionLoading,
    language,
    onSelectProblem,
    onOpenStudio,
    onRetrySolution,
  } = props;
  const problem = problems.find(({ memory }) => memory.id === activeProblemId) ?? problems[0]!;
  const [stepOrder, setStepOrder] = useState<string[]>(() => shiftedSteps(problem.memory));
  const [stepsCorrect, setStepsCorrect] = useState(false);
  const [stepsChecked, setStepsChecked] = useState(false);
  const [gapAnswer, setGapAnswer] = useState('');
  const [gapCorrect, setGapCorrect] = useState(false);
  const [rebuilt, setRebuilt] = useState(false);

  useEffect(() => {
    setStepOrder(shiftedSteps(problem.memory));
    setStepsCorrect(false);
    setStepsChecked(false);
    setGapAnswer('');
    setGapCorrect(false);
    setRebuilt(false);
  }, [problem.memory]);

  const { gapIndex, gapLine, previewStart, previewLines } = useMemo(
    () => codeGapFor(solution?.code?.text),
    [solution?.code?.text],
  );
  const normalizedCorrect = isStepOrderCorrect(stepOrder, problem.memory.steps);

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stepOrder.length) return;
    setStepOrder((current) => swapStep(current, index, delta));
    setStepsCorrect(false);
    setStepsChecked(false);
  };

  return (
    <div className="memory-canvas memory-canvas--rebuild">
      <CanvasIntro
        eyebrow="Canvas 07 · solution reconstruction"
        title="Recover the solution from intent to syntax"
        description="Order the algorithm, restore a missing line, then assemble the preferred-language implementation."
        action={
          <ProblemPicker problems={problems} value={problem.memory.id} onChange={onSelectProblem} />
        }
      />
      <figure className="memory-scene-frame memory-scene-frame--rebuild">
        <MemorySceneSvg problemId={problem.memory.id} emphasis="story" />
        <figcaption>
          Hold the landmark in mind, then rebuild the decisions it represents.
        </figcaption>
      </figure>
      <div className="memory-rebuild-grid">
        <section className="memory-rebuild-stage" data-complete={stepsCorrect || undefined}>
          <header>
            <span>01</span>
            <div>
              <p>Algorithm recipe</p>
              <h3>Put the decisions in order</h3>
            </div>
            {stepsCorrect ? <CheckIcon size={18} /> : null}
          </header>
          <ol className="memory-step-puzzle">
            {stepOrder.map((step, index) => (
              <li key={step}>
                <span>{index + 1}</span>
                <p>{step}</p>
                <div>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Move step ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                  >
                    <ChevronUpIcon size={15} />
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Move step ${index + 1} down`}
                    disabled={index === stepOrder.length - 1}
                    onClick={() => moveStep(index, 1)}
                  >
                    <ChevronDownIcon size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <button
            tabIndex={0}
            type="button"
            className="memory-check-action"
            onClick={() => {
              setStepsChecked(true);
              setStepsCorrect(normalizedCorrect);
            }}
          >
            <BookOpenCheckIcon size={16} /> Check order
          </button>
          {stepsChecked && !stepsCorrect ? (
            <small>Use the invariant to decide what state must exist before each step.</small>
          ) : null}
        </section>

        <section
          className="memory-rebuild-stage"
          data-locked={!stepsCorrect || undefined}
          data-complete={gapCorrect || undefined}
        >
          <header>
            <span>02</span>
            <div>
              <p>Code gap</p>
              <h3>Restore the missing line</h3>
            </div>
            {gapCorrect ? <CheckIcon size={18} /> : null}
          </header>
          {!stepsCorrect ? (
            <div className="memory-stage-lock">
              <LockKeyholeIcon size={18} /> Complete the recipe first.
            </div>
          ) : solutionLoading ? (
            <div className="memory-loading">Loading {language} only for this problem…</div>
          ) : gapLine ? (
            <>
              <pre className="memory-code-gap">
                {previewLines.map((line, index) => {
                  const sourceIndex = previewStart + index;
                  return (
                    <code key={`${sourceIndex}:${line}`}>
                      {sourceIndex === gapIndex ? '    _____' : line}
                      {'\n'}
                    </code>
                  );
                })}
              </pre>
              <label className="memory-gap-input">
                <span>Missing line</span>
                <input
                  value={gapAnswer}
                  spellCheck={false}
                  onChange={(event) => {
                    setGapAnswer(event.target.value);
                    setGapCorrect(false);
                  }}
                  onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                    if (event.key === 'Enter') setGapCorrect(gapAnswer.trim() === gapLine);
                  }}
                />
              </label>
              <button
                tabIndex={0}
                type="button"
                className="memory-check-action"
                onClick={() => setGapCorrect(gapAnswer.trim() === gapLine)}
              >
                <Code2Icon size={16} /> Check line
              </button>
            </>
          ) : (
            <div className="memory-offline">
              <CircleAlertIcon size={17} />
              <span>Authored memory content remains available while code is offline.</span>
              <button tabIndex={0} type="button" onClick={onRetrySolution}>
                Retry
              </button>
              <button tabIndex={0} type="button" onClick={onOpenStudio}>
                Open in Studio
              </button>
            </div>
          )}
        </section>

        <section
          className="memory-rebuild-stage memory-rebuild-stage--code"
          data-locked={!gapCorrect || undefined}
          data-complete={rebuilt || undefined}
        >
          <header>
            <span>03</span>
            <div>
              <p>Full reconstruction</p>
              <h3>Assemble the implementation</h3>
            </div>
            {rebuilt ? <CheckIcon size={18} /> : null}
          </header>
          {!gapCorrect ? (
            <div className="memory-stage-lock">
              <LockKeyholeIcon size={18} /> Restore the missing line first.
            </div>
          ) : solution?.pieces.length ? (
            <Suspense
              fallback={
                <div className="memory-stage-lock" role="status">
                  Preparing the reconstruction studio…
                </div>
              }
            >
              <ReassemblePane
                key={`${problem.memory.id}:${solution.code?.lang ?? language}`}
                pieces={solution.pieces}
                lang={solution.code?.lang ?? language}
                resetOnWrong
                onComplete={() => setRebuilt(true)}
              />
            </Suspense>
          ) : (
            <div className="memory-offline">
              <span>No reconstructable code pieces were found.</span>
              <button tabIndex={0} type="button" onClick={onOpenStudio}>
                Open in Studio
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

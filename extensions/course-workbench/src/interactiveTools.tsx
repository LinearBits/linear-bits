import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleXIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import type {
  CourseStudyDecisionOption,
  CourseStudyDecisionTree,
  CourseStudyMemoryInspector,
  CourseStudyRefactorClinic,
} from '@linearbits/sdk';
import { Badge, Button, Callout, cn, focusRing } from '@linearbits/sdk/ui';
import { FieldSelect } from './controls';
import { formatNumber } from './format';
import { Columns } from './layout';
import { CodeBlock, ItemLinks, StudyText } from './studyUi';

type DecisionResult = NonNullable<CourseStudyDecisionOption['result']>;

export function DecisionTreeTool({
  tree,
  hideSummary = false,
}: {
  readonly tree: CourseStudyDecisionTree;
  readonly hideSummary?: boolean | undefined;
}) {
  const [path, setPath] = useState<readonly string[]>([tree.rootId]);
  const [chosenLabels, setChosenLabels] = useState<readonly string[]>([]);
  const [result, setResult] = useState<DecisionResult | null>(null);
  const node = tree.nodes[path[path.length - 1] ?? tree.rootId];
  const rootRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const focusStep = useRef(false);

  // A step replaces the buttons, so the focused one may be gone: focus the new step instead.
  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    stepRef.current?.focus();
  }, [path, result]);

  const step = (move: () => void) => {
    focusStep.current = rootRef.current?.contains(document.activeElement) ?? false;
    move();
  };
  const choose = (option: CourseStudyDecisionOption) =>
    step(() => {
      setChosenLabels([...chosenLabels, option.label]);
      if (option.result) setResult(option.result);
      else if (option.nextId) setPath([...path, option.nextId]);
    });
  const back = () =>
    step(() => {
      setChosenLabels(chosenLabels.slice(0, -1));
      if (result) setResult(null);
      else setPath(path.slice(0, -1));
    });
  const jumpTo = (index: number) =>
    step(() => {
      setResult(null);
      setPath(path.slice(0, index + 1));
      setChosenLabels(chosenLabels.slice(0, index));
    });
  const restart = () =>
    step(() => {
      setPath([tree.rootId]);
      setChosenLabels([]);
      setResult(null);
    });

  return (
    <div ref={rootRef} className="flex max-w-4xl flex-col gap-4">
      {!hideSummary ? (
        <p className="text-xs leading-relaxed text-ink3">{tree.summary}</p>
      ) : null}

      {/* Interactive decision trail */}
      {path.length > 1 || result ? (
        <nav aria-label="Decision path" className="flex flex-wrap items-center gap-1.5 text-xs">
          {path.map((nodeId, index) => {
            const isCurrent = !result && index === path.length - 1;
            const choiceText = chosenLabels[index];
            return (
              <span key={`${nodeId}-${index}`} className="inline-flex items-center gap-1.5">
                {index > 0 ? (
                  <ChevronRightIcon className="size-3.5 text-ink3/60 rtl:-scale-x-100" aria-hidden="true" />
                ) : null}
                <button tabIndex={isCurrent ? -1 : 0}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => jumpTo(index)}
                  className={cn(
                    focusRing,
                    'inline-flex max-w-[16rem] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    isCurrent
                      ? 'border-[var(--accent)]/40 bg-[var(--accent)]/12 text-ink'
                      : 'border-edge/70 bg-panel2/40 text-ink2 hover:border-border-control hover:text-ink',
                  )}
                >
                  <span className="tabular-nums text-ink3">Q{index + 1}</span>
                  {choiceText ? <span className="truncate">{choiceText}</span> : null}
                </button>
              </span>
            );
          })}
          {result ? (
            <span className="inline-flex items-center gap-1.5">
              <ChevronRightIcon className="size-3.5 text-ink3/60 rtl:-scale-x-100" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 rounded-full border border-good/40 bg-good/12 px-2.5 py-1 text-[11px] font-semibold text-good">
                <CheckCircle2Icon className="size-3 shrink-0" aria-hidden="true" />
                Recommendation
              </span>
            </span>
          ) : null}
        </nav>
      ) : null}

      <div ref={stepRef} tabIndex={-1} className="flex flex-col rounded-xl outline-none">
        {result ? (
          <div className="flex flex-col gap-4 rounded-xl border border-good/40 bg-[var(--tint-emerald-bg,var(--surface))] p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-good text-[var(--good-contrast)]"
                >
                  <SparklesIcon className="size-4" />
                </span>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-medium text-good">Recommended approach</p>
                  <p className="text-base font-semibold leading-snug text-ink">{result.title}</p>
                </div>
              </div>
              {result.complexity ? (
                <Badge tone="accent" className="font-mono">
                  {result.complexity}
                </Badge>
              ) : null}
            </div>
            <p className="max-w-[66ch] text-[13px] leading-relaxed text-ink2">
              <StudyText text={result.recommendation} />
            </p>
            {result.snippet ? (
              <CodeBlock code={result.snippet} label={result.title} title="Snippet" tone="good" />
            ) : null}
            <ItemLinks ids={result.itemIds ?? []} />
          </div>
        ) : node ? (
          <div className="flex flex-col gap-4 rounded-xl border border-edge/80 bg-panel2/20 p-5">
            <div className="space-y-1.5">
              <span className="inline-flex items-center rounded-full border border-edge/80 bg-panel px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink3">
                Question {formatNumber(path.length)}
              </span>
              <p className="text-balance text-base font-semibold leading-snug text-ink sm:text-[17px]">
                <StudyText text={node.prompt} />
              </p>
              {node.context ? (
                <p className="max-w-[66ch] text-xs leading-relaxed text-ink3">
                  <StudyText text={node.context} />
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              {node.options.map((option, index) => (
                <button tabIndex={0}
                  key={index}
                  type="button"
                  onClick={() => choose(option)}
                  className={cn(
                    focusRing,
                    'group flex w-full items-center gap-3 rounded-xl border border-edge/80 bg-panel px-3.5 py-3 text-start text-[13px] font-medium text-ink transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-[var(--accent)]/50 hover:bg-panel2/70 active:scale-[0.99] motion-reduce:transition-none',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-md border border-edge/80 bg-panel2/70 font-mono text-[11px] font-semibold tabular-nums text-ink3 transition-colors group-hover:border-[var(--accent)]/45 group-hover:text-[var(--accent)]"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 leading-snug">
                    <StudyText text={option.label} />
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-ink3 transition-transform duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-[var(--accent)] rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Callout tone="warn">
            This decision tree has no node named “{path[path.length - 1]}”.
          </Callout>
        )}
      </div>

      {path.length > 1 || result ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={back}>
            <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
            Back
          </Button>
          <Button size="sm" variant="ghost" onClick={restart}>
            <RotateCcwIcon className="size-3.5" aria-hidden="true" />
            Start over
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const POINTER_TONES = [
  'border-[var(--tint-emerald-line,var(--edge))] bg-[var(--tint-emerald-bg,var(--panel2))] text-[var(--tint-emerald,var(--accent))]',
  'border-[var(--tint-sky-line,var(--edge))] bg-[var(--tint-sky-bg,var(--panel2))] text-[var(--tint-sky,var(--accent))]',
  'border-[var(--tint-violet-line,var(--edge))] bg-[var(--tint-violet-bg,var(--panel2))] text-[var(--tint-violet,var(--accent))]',
  'border-[var(--tint-amber-line,var(--edge))] bg-[var(--tint-amber-bg,var(--panel2))] text-[var(--tint-amber,var(--warn))]',
] as const;

export function MemoryTool({
  inspector,
  hideSummary = false,
}: {
  readonly inspector: CourseStudyMemoryInspector;
  readonly hideSummary?: boolean | undefined;
}) {
  const [scenarioId, setScenarioId] = useState(inspector.scenarios[0]?.id ?? '');
  const [stepIndex, setStepIndex] = useState(0);
  const [activeTarget, setActiveTarget] = useState<string | null>(null);

  const scenario =
    inspector.scenarios.find((candidate) => candidate.id === scenarioId) ?? inspector.scenarios[0];
  const step = scenario?.steps[stepIndex];
  const stepCount = scenario?.steps.length ?? 0;
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  /** The other step button, once the one pressed is disabled at the first or last step. */
  const focusAfter = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    focusAfter.current?.focus();
    focusAfter.current = null;
  }, [stepIndex]);

  const goTo = (index: number) => {
    setActiveTarget(null);
    setStepIndex(index);
  };
  const stepBy = (delta: 1 | -1) => {
    const index = stepIndex + delta;
    if (index === 0) focusAfter.current = nextRef.current;
    else if (index >= stepCount - 1) focusAfter.current = previousRef.current;
    goTo(index);
  };

  // Stable color tag per referenced heap object id in the current step.
  const targetTone = new Map<string, string>();
  step?.heap.forEach((obj, idx) => {
    targetTone.set(obj.id, POINTER_TONES[idx % POINTER_TONES.length]!);
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!hideSummary ? (
        <p className="max-w-[70ch] text-xs leading-relaxed text-ink3">{inspector.summary}</p>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        {inspector.scenarios.length > 1 ? (
          <FieldSelect
            label="Scenario"
            value={scenario?.id ?? ''}
            options={inspector.scenarios.map((candidate) => ({
              value: candidate.id,
              label: candidate.title,
            }))}
            onChange={(event) => {
              setScenarioId(event.target.value);
              setStepIndex(0);
              setActiveTarget(null);
            }}
            wrapperClassName="w-full max-w-xl"
          />
        ) : null}

        {stepCount > 0 ? (
          <div className="flex items-center gap-1.5">
            <Button
              ref={previousRef}
              size="sm"
              variant="ghost"
              disabled={stepIndex === 0}
              onClick={() => stepBy(-1)}
            >
              <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              Previous step
            </Button>
            <Button
              ref={nextRef}
              size="sm"
              variant="primary"
              disabled={stepIndex >= stepCount - 1}
              onClick={() => stepBy(1)}
            >
              Next step
              <ArrowRightIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      {/* Clickable step timeline */}
      {scenario && scenario.steps.length > 1 ? (
        <ol
          aria-label="Execution steps"
          className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1"
        >
          {scenario.steps.map((s, idx) => {
            const active = idx === stepIndex;
            const past = idx < stepIndex;
            return (
              <li key={idx} className="shrink-0">
                <button tabIndex={0}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => goTo(idx)}
                  className={cn(
                    focusRing,
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-[var(--accent)]/50 bg-[var(--accent)]/12 text-ink'
                      : past
                        ? 'border-edge/70 bg-panel2/50 text-ink2 hover:text-ink'
                        : 'border-edge/60 bg-transparent text-ink3 hover:bg-panel2/40 hover:text-ink',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-4 place-items-center rounded-full text-[10px] font-semibold tabular-nums',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'bg-panel2 text-ink3',
                    )}
                  >
                    {idx + 1}
                  </span>
                  <span className="max-w-[14rem] truncate">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {scenario ? (
        <CodeBlock code={scenario.code} label={scenario.title} title={scenario.title} />
      ) : null}

      {step ? (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/6 px-4 py-3">
            <p className="text-xs font-semibold text-ink">
              Step {formatNumber(stepIndex + 1)} of {formatNumber(stepCount)}: {step.label}
            </p>
            <p className="max-w-[74ch] text-[13px] leading-relaxed text-ink2">
              <StudyText text={step.explanation} />
            </p>
          </div>

          <Columns from="md">
            <section
              aria-label="Stack"
              className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-edge/80 bg-panel2/25 p-3.5"
            >
              <header className="flex items-center justify-between border-b border-edge/60 pb-2">
                <p className="text-xs font-semibold text-ink">Stack</p>
                <span className="text-[11px] tabular-nums text-ink3">
                  {step.stack.length} {step.stack.length === 1 ? 'frame' : 'frames'}
                </span>
              </header>
              {step.stack.length ? (
                <ul dir="ltr" className="flex flex-col gap-1.5 font-mono text-xs">
                  {step.stack.map((frame, index) => {
                    const ptrTone = frame.targetId
                      ? (targetTone.get(frame.targetId) ?? POINTER_TONES[0])
                      : undefined;
                    const highlighted = Boolean(frame.targetId && activeTarget === frame.targetId);
                    return (
                      <li
                        key={index}
                        onMouseEnter={() => frame.targetId && setActiveTarget(frame.targetId)}
                        onMouseLeave={() => setActiveTarget(null)}
                        className={cn(
                          'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors',
                          highlighted
                            ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10'
                            : 'border-edge/60 bg-panel',
                        )}
                      >
                        <span className="flex items-baseline gap-1.5">
                          <span className="font-semibold text-ink">{frame.name}</span>
                          <span className="text-ink3">=</span>
                          <span className="text-ink2">{frame.value}</span>
                        </span>
                        {frame.targetId ? (
                          <button tabIndex={0}
                            type="button"
                            onFocus={() => setActiveTarget(frame.targetId ?? null)}
                            onBlur={() => setActiveTarget(null)}
                            onClick={() =>
                              setActiveTarget((prev) =>
                                prev === frame.targetId ? null : (frame.targetId ?? null),
                              )
                            }
                            className={cn(
                              focusRing,
                              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold',
                              ptrTone,
                            )}
                          >
                            <span aria-hidden="true">→</span>
                            {frame.targetId}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs italic text-ink3">No active stack variables in this step.</p>
              )}
            </section>

            <section
              aria-label="Heap"
              className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-edge/80 bg-panel2/25 p-3.5"
            >
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 pb-2">
                <p className="text-xs font-semibold text-ink">Heap</p>
                <div className="flex items-center gap-2 text-[11px] text-ink3">
                  {step.heap.some((obj) => obj.fields.some((f) => f.highlight)) ? (
                    <span className="inline-flex items-center gap-1">
                      <span
                        aria-hidden="true"
                        className="inline-block h-2.5 w-0.5 rounded-full bg-[var(--accent)]"
                      />
                      Changed in step
                    </span>
                  ) : null}
                  <span className="tabular-nums">
                    {step.heap.length} {step.heap.length === 1 ? 'object' : 'objects'}
                  </span>
                </div>
              </header>
              {step.heap.length ? (
                <div className="flex flex-col gap-2">
                  {step.heap.map((object) => {
                    const objTone = targetTone.get(object.id) ?? POINTER_TONES[0];
                    const isTargeted = activeTarget === object.id;
                    const dimmed = activeTarget !== null && !isTargeted;
                    return (
                      <div
                        key={object.id}
                        onMouseEnter={() => setActiveTarget(object.id)}
                        onMouseLeave={() => setActiveTarget(null)}
                        className={cn(
                          'flex flex-col gap-2 rounded-lg border bg-panel p-2.5 transition-[border-color,opacity,box-shadow] duration-150',
                          isTargeted
                            ? 'border-[var(--accent)]/60 shadow-sm ring-1 ring-[var(--accent)]/30'
                            : 'border-edge/70',
                          dimmed && 'opacity-55',
                        )}
                      >
                        <div dir="ltr" className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                          <span
                            className={cn(
                              'rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold',
                              objTone,
                            )}
                          >
                            {object.id}
                          </span>
                          <Badge>{object.kind}</Badge>
                          {object.header ? (
                            <span className="text-[11px] text-ink3">{object.header}</span>
                          ) : null}
                        </div>
                        <ul dir="ltr" className="divide-y divide-edge/50 font-mono text-xs text-ink2">
                          {object.fields.map((field, index) => (
                            <li
                              key={index}
                              className={cn(
                                'flex items-baseline justify-between gap-2 px-1.5 py-1',
                                field.highlight &&
                                  'rounded-md border-s-2 border-[var(--accent)] bg-[var(--accent)]/10 font-semibold text-ink',
                              )}
                            >
                              <span className="text-ink3">{field.label}</span>
                              <span className={field.highlight ? 'text-[var(--accent)]' : 'text-ink2'}>
                                {field.value}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs italic text-ink3">No heap objects in this step.</p>
              )}
            </section>
          </Columns>

          {step.output ? (
            <CodeBlock code={step.output} label="Output" title="stdout" tone="terminal" />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function ClinicTool({
  clinic,
  hideSummary = false,
}: {
  readonly clinic: CourseStudyRefactorClinic;
  readonly hideSummary?: boolean | undefined;
}) {
  const [drillId, setDrillId] = useState(clinic.drills[0]?.id ?? '');
  const [picked, setPicked] = useState<number | null>(null);
  const [solved, setSolved] = useState<ReadonlySet<string>>(() => new Set());
  const verdictRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  /** The other drill button, once the one pressed is disabled at the first or last drill. */
  const focusAfter = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    focusAfter.current?.focus();
    focusAfter.current = null;
  }, [drillId]);

  const drillIndex = Math.max(
    0,
    clinic.drills.findIndex((candidate) => candidate.id === drillId),
  );
  const drill = clinic.drills[drillIndex] ?? clinic.drills[0];
  if (!drill) return <p className="text-xs text-ink3">{clinic.summary}</p>;
  const choice = picked === null ? undefined : drill.choices[picked];

  const selectDrill = (id: string) => {
    setDrillId(id);
    setPicked(null);
  };

  const stepBy = (delta: 1 | -1) => {
    const index = drillIndex + delta;
    if (index === 0) focusAfter.current = nextRef.current;
    else if (index >= clinic.drills.length - 1) focusAfter.current = previousRef.current;
    selectDrill(clinic.drills[index]!.id);
  };

  const pickChoice = (index: number) => {
    setPicked(index);
    if (drill.choices[index]?.correct) {
      setSolved((prev) => new Set(prev).add(drill.id));
    }
    requestAnimationFrame(() => {
      verdictRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    });
  };

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      {!hideSummary ? (
        <p className="text-xs leading-relaxed text-ink3">{clinic.summary}</p>
      ) : null}

      {clinic.drills.length > 1 ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <FieldSelect
            label="Drill"
            value={drill.id}
            options={clinic.drills.map((candidate) => ({
              value: candidate.id,
              label: `${candidate.category} · ${candidate.title}`,
            }))}
            onChange={(event) => selectDrill(event.target.value)}
            wrapperClassName="w-full max-w-xl"
          />
          <div className="flex items-center gap-2">
            <Badge tone={solved.size === clinic.drills.length ? 'good' : 'neutral'} className="tabular-nums">
              {solved.size} of {clinic.drills.length} solved
            </Badge>
            <div className="flex items-center gap-1">
              <Button
                ref={previousRef}
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label="Previous drill"
                disabled={drillIndex === 0}
                onClick={() => stepBy(-1)}
              >
                <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </Button>
              <Button
                ref={nextRef}
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label="Next drill"
                disabled={drillIndex >= clinic.drills.length - 1}
                onClick={() => stepBy(1)}
              >
                <ArrowRightIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Symptom brief */}
      <div className="flex flex-col gap-3 rounded-xl border border-edge/80 bg-panel2/20 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{drill.category}</Badge>
          {solved.has(drill.id) ? <Badge tone="good">Solved</Badge> : null}
        </div>
        <div className="rounded-lg border border-warn/30 bg-[var(--tint-amber-bg,var(--warnbg))] px-3 py-2 text-xs leading-relaxed text-ink">
          <span className="font-semibold text-warn">Symptom: </span>
          <StudyText text={drill.symptom} />
        </div>
        <CodeBlock code={drill.buggyCode} label="Buggy code" title="Buggy code" tone="bad" />
      </div>

      {/* Diagnosis choices */}
      <div className="flex flex-col gap-2.5">
        <p className="text-[15px] font-semibold leading-snug text-ink">
          <StudyText text={drill.prompt} />
        </p>
        <div className="flex flex-col gap-2">
          {drill.choices.map((option, index) => {
            const isPicked = picked === index;
            const correct = Boolean(option.correct);
            return (
              <button tabIndex={0}
                key={index}
                type="button"
                aria-pressed={isPicked}
                onClick={() => pickChoice(index)}
                className={cn(
                  focusRing,
                  'flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-start text-[13px] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.99] motion-reduce:transition-none',
                  isPicked
                    ? correct
                      ? 'border-good/55 bg-[var(--tint-emerald-bg,var(--panel))] font-medium text-ink'
                      : 'border-bad/55 bg-[var(--tint-coral-bg,var(--panel))] font-medium text-ink'
                    : 'border-edge/80 bg-panel text-ink2 hover:border-border-control hover:bg-panel2/60 hover:text-ink',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border font-mono text-[11px] font-semibold',
                    isPicked
                      ? correct
                        ? 'border-good bg-good text-[var(--good-contrast)]'
                        : 'border-bad bg-bad text-[var(--bad-contrast)]'
                      : 'border-edge/80 bg-panel2/80 text-ink3',
                  )}
                >
                  {isPicked ? (
                    correct ? (
                      <CheckCircle2Icon className="size-3.5" />
                    ) : (
                      <CircleXIcon className="size-3.5" />
                    )
                  ) : (
                    CHOICE_LETTERS[index] ?? index + 1
                  )}
                </span>
                <span className="min-w-0 flex-1 leading-relaxed">
                  <StudyText text={option.label} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {choice ? (
        <div ref={verdictRef}>
        <Callout
          tone={choice.correct ? 'good' : 'bad'}
          title={choice.correct ? 'Correct' : 'Not quite'}
          role="status"
        >
          <div className="flex flex-col gap-3">
            <p className="max-w-[68ch] text-[13px] leading-relaxed text-ink2">
              <StudyText text={choice.feedback} />
            </p>
            {choice.correct && choice.fixedCode ? (
              <CodeBlock
                code={choice.fixedCode}
                label="Fixed code"
                title="Fixed code"
                tone="good"
              />
            ) : null}
          </div>
        </Callout>
        </div>
      ) : null}
    </div>
  );
}

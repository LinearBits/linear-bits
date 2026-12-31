/**
 * Slim teaching-panel factories for the animation runtime.
 *
 * The learning app keeps its full Cases/Quiz/Simulate UI (canvas actions,
 * persistence, seeded quiz runs). Here we provide the same factories so
 * `wireTeachingStack` and plugin modules typecheck and run in the hub
 * preview — panels render a lightweight stand-in that still honors
 * `QuizConfig.shuffle`.
 */
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type {
  Frame,
  PanelProps,
  PluginViewProps,
  QuizQuestion,
  SampleInput,
  Verdict,
} from '../core/types';
import { usePlayer } from '../core/usePlayer';
import { cn } from '../utils/cn';
import { vizText } from './vizTokens';

export type { QuizChoice, QuizQuestion } from '../core/types';

export interface WorkedCase<I = unknown> {
  id: string;
  /** Display title in the Cases panel (preferred over `label`). */
  title?: string;
  /** Alias used by some older cases. */
  label?: string;
  input: I;
  /** Human-readable input summary shown in the cases list. */
  inputLabel?: string;
  /** Short outcome label (e.g. "found at i=2"). */
  returns?: string;
  tone?: 'ok' | 'bad' | 'warn' | string;
  /** Frame index to show (default: last). */
  frame?: number;
  question?: string;
  answer?: string;
  note?: string;
}

export interface QuizConfig {
  id?: string;
  /** Randomize question order and each question's choices (once per mount). */
  shuffle?: boolean;
}

function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

type ReplaceablePracticePanel = ComponentType<PanelProps> & {
  __algoCanvasView?: ComponentType<PluginViewProps<any>>;
  __algoCanvasRebuild?: (View: ComponentType<PluginViewProps<any>>) => ComponentType<PanelProps>;
};

function markPracticePanel<S>(
  Panel: ComponentType<PanelProps>,
  View: ComponentType<PluginViewProps<S>>,
  rebuild: (View: ComponentType<PluginViewProps<S>>) => ComponentType<PanelProps>,
): ComponentType<PanelProps> {
  const target = Panel as ReplaceablePracticePanel;
  target.__algoCanvasView = View as ComponentType<PluginViewProps<any>>;
  target.__algoCanvasRebuild = rebuild as (
    View: ComponentType<PluginViewProps<any>>,
  ) => ComponentType<PanelProps>;
  return Panel;
}

export function replacePracticePanelView<S>(
  Panel: ComponentType<PanelProps>,
  View: ComponentType<PluginViewProps<S>>,
): ComponentType<PanelProps> {
  const rebuild = (Panel as ReplaceablePracticePanel).__algoCanvasRebuild;
  return rebuild ? rebuild(View as ComponentType<PluginViewProps<any>>) : Panel;
}

export function practicePanelUsesView<S>(
  Panel: ComponentType<PanelProps>,
  View: ComponentType<PluginViewProps<S>>,
): boolean {
  return (Panel as ReplaceablePracticePanel).__algoCanvasView === View;
}

/** Build a self-contained multiple-choice quiz panel from question data. */
export function makeQuizPanel(quiz: QuizQuestion[], config: QuizConfig = {}) {
  return function QuizPanel() {
    const [i, setI] = useState(0);
    const [picked, setPicked] = useState<number | null>(null);
    // Drawn once per quiz identity: re-shuffling on unrelated renders would move
    // a choice out from under the learner mid-question.
    const questions = useMemo(
      () =>
        config.shuffle ? shuffled(quiz).map((q) => ({ ...q, choices: shuffled(q.choices) })) : quiz,
      [quiz, config.shuffle],
    );
    const prevQuestionsRef = useRef(questions);
    useEffect(() => {
      if (prevQuestionsRef.current === questions) return;
      prevQuestionsRef.current = questions;
      setI(0);
      setPicked(null);
    }, [questions]);
    const q = questions[i];
    if (!q) return <div className={vizText.sm}>No quiz questions.</div>;
    const answered = picked !== null;
    return (
      <div className="flex flex-col gap-3 p-3">
        <p className={vizText.base}>{q.prompt}</p>
        {q.promptCode && (
          <pre className={cn(vizText.sm, 'whitespace-pre-wrap break-words rounded border p-2')}>
            {q.promptCode}
          </pre>
        )}
        <ul className="flex flex-col gap-1.5">
          {q.choices.map((c, idx) => {
            const isPicked = picked === idx;
            const show = answered && (isPicked || c.correct);
            return (
              <li key={idx}>
                <button
                  tabIndex={answered ? -1 : 0}
                  type="button"
                  disabled={answered}
                  onClick={() => setPicked(idx)}
                  className={cn(
                    'w-full rounded border px-2 py-1.5 text-left',
                    vizText.sm,
                    show && c.correct && 'border-emerald-500 bg-emerald-500/10',
                    show && isPicked && !c.correct && 'border-rose-500 bg-rose-500/10',
                  )}
                >
                  {c.label}
                </button>
              </li>
            );
          })}
        </ul>
        {answered && (
          <div className="flex items-center justify-between gap-2">
            <p className={cn(vizText.xs, 'text-ink2')}>{q.explain}</p>
            <button
              tabIndex={0}
              type="button"
              className={cn(vizText.xs, 'rounded border px-2 py-1')}
              onClick={() => {
                setPicked(null);
                setI((x) => (x + 1) % questions.length);
              }}
            >
              Next
            </button>
          </div>
        )}
      </div>
    );
  };
}

export function makeCasesPanel<I, S>(opts: {
  record: (input: I) => Frame<S>[];
  View: ComponentType<PluginViewProps<S>>;
  good: WorkedCase<I>[];
  bad?: WorkedCase<I>[];
  goodLabel?: string;
  badLabel?: string;
  intro?: string;
}): ComponentType<PanelProps> {
  const { record, View, good, bad = [], intro } = opts;
  const CasesPanel = function CasesPanel() {
    const all = useMemo(
      () => [
        ...good.map((c) => ({ ...c, kind: 'good' as const })),
        ...bad.map((c) => ({ ...c, kind: 'bad' as const })),
      ],
      [],
    );
    const [sel, setSel] = useState(0);
    const c = all[sel] ?? all[0];
    const frames = useMemo(() => (c ? record(c.input) : []), [c]);
    const fi = c?.frame ?? Math.max(0, frames.length - 1);
    const frameIndex = Math.min(fi, Math.max(0, frames.length - 1));
    const frame = frames[frameIndex];
    const previousFrame = frameIndex > 0 ? (frames[frameIndex - 1] ?? null) : null;
    return (
      <div className="flex flex-col gap-3 p-3">
        {intro ? <p className={cn(vizText.sm, 'text-ink2')}>{intro}</p> : null}
        <div className="flex flex-wrap gap-1">
          {all.map((item, idx) => (
            <button
              tabIndex={0}
              key={item.id}
              type="button"
              onClick={() => setSel(idx)}
              className={cn(
                'rounded border px-2 py-1',
                vizText.xs,
                sel === idx && 'border-ink bg-panel',
              )}
            >
              {item.title ?? item.label ?? item.id}
            </button>
          ))}
        </div>
        {frame ? <View frame={frame} previousFrame={previousFrame} /> : null}
        {c?.note ? <p className={cn(vizText.xs, 'text-ink2')}>{c.note}</p> : null}
      </div>
    );
  };
  return markPracticePanel(CasesPanel, View, (NextView) =>
    makeCasesPanel({ ...opts, View: NextView }),
  );
}

export function makeSimulatePanel<I, S>(opts: {
  inputs: SampleInput<I>[];
  record: (input: I) => Frame<S>[];
  View: ComponentType<PluginViewProps<S>>;
  question?: string;
  verdict?: (frames: Frame<S>[]) => Verdict;
}): ComponentType<PanelProps> {
  const { inputs, record, View, question, verdict } = opts;
  const SimulatePanel = function SimulatePanel() {
    const [inputIdx, setInputIdx] = useState(0);
    const input = inputs[inputIdx] ?? inputs[0];
    const frames = useMemo(() => (input ? record(input.value) : []), [input]);
    const player = usePlayer(Math.max(frames.length, 1), frames);
    const frame = frames[player.index] ?? frames[0];
    const previousFrame = player.index > 0 ? (frames[player.index - 1] ?? null) : null;
    const v = verdict && frames.length ? verdict(frames) : null;
    return (
      <div className="flex flex-col gap-3 p-3">
        {question ? <p className={vizText.sm}>{question}</p> : null}
        <div className="flex flex-wrap gap-1">
          {inputs.map((inp, idx) => (
            <button
              tabIndex={0}
              key={inp.id}
              type="button"
              aria-pressed={inputIdx === idx}
              onClick={() => setInputIdx(idx)}
              className={cn(
                'rounded border px-2 py-1',
                vizText.xs,
                inputIdx === idx && 'border-ink bg-panel',
              )}
            >
              {inp.label}
            </button>
          ))}
        </div>
        {frame ? <View frame={frame} previousFrame={previousFrame} /> : null}
        <div className="flex items-center gap-2" role="group" aria-label="Playback controls">
          <button
            tabIndex={0}
            type="button"
            className="rounded border px-2 py-1 disabled:opacity-40"
            disabled={player.index <= 0}
            aria-label="Previous step"
            onClick={player.prev}
          >
            Prev
          </button>
          <button
            tabIndex={0}
            type="button"
            className="rounded border px-2 py-1"
            aria-label={player.isPlaying ? 'Pause playback' : 'Play animation'}
            onClick={player.togglePlay}
          >
            {player.isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className="rounded border px-2 py-1 disabled:opacity-40"
            disabled={player.index >= player.total - 1}
            aria-label="Next step"
            onClick={player.next}
          >
            Next
          </button>
          <span className={vizText.xs} aria-live="polite">
            {player.index + 1}/{player.total}
          </span>
          {v ? <span className={vizText.xs}>{v.label}</span> : null}
        </div>
      </div>
    );
  };
  return markPracticePanel(SimulatePanel, View, (NextView) =>
    makeSimulatePanel({ ...opts, View: NextView }),
  );
}

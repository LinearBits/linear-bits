import { useEffect, useRef, useState } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  ActivityIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GitBranchIcon,
  Grid3X3Icon,
  Layers3Icon,
  PaintbrushIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  ScaleIcon,
  ServerIcon,
  ShuffleIcon,
} from 'lucide-react';
import type { DesignProblem } from '@/content/designProblems';
import { getDesignAnimation } from '@linear-anim/animations/src/imported/prepSimulators/designDiagrams/animations/registry';
import { DesignMiniCanvas } from './DesignMiniCanvas';
import { useStepPlayer } from '@/lib/canvas/useStepPlayer';

type DesignProblemCardData = {
  index: string;
  problem: DesignProblem;
};

export type DesignProblemFlowNode = Node<DesignProblemCardData, 'design-problem-card'>;

const ILLUSTRATION_ICONS = {
  interval: PaintbrushIcon,
  tree: GitBranchIcon,
  grid: Grid3X3Icon,
  balance: ScaleIcon,
  cycle: ShuffleIcon,
  stream: ActivityIcon,
  server: ServerIcon,
  snapshot: Layers3Icon,
} as const;

const CARD_STEPS = [0, 1, 2, 3, 4, 5] as const;

function DesignIllustration({
  problem,
  step,
  running,
}: {
  problem: DesignProblem;
  step: number;
  running: boolean;
}) {
  const Icon = ILLUSTRATION_ICONS[problem.illustration];
  return (
    <div
      className={`design-problem-illustration is-${problem.illustration}${running ? ' is-running' : ''}`}
      aria-hidden="true"
    >
      <Icon size={24} />
      <div className="design-problem-illustration__scene">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={index <= step ? 'is-lit' : undefined} />
        ))}
      </div>
    </div>
  );
}

export function DesignProblemCardNode({ data }: NodeProps<DesignProblemFlowNode>) {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const { problem } = data;
  const Anim = getDesignAnimation(problem.id);

  const playerTick = useStepPlayer(6, { intervalMs: 620, playing: running });
  const lastTickRef = useRef(playerTick);

  useEffect(() => {
    if (lastTickRef.current === playerTick) return;
    lastTickRef.current = playerTick;
    if (!running) return;
    const next = Math.min(5, step + 1);
    setStep(next);
    if (next >= 5) setRunning(false);
  }, [playerTick, running, step]);

  const handlePlayToggle = () => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setStep(5);
      setRunning(false);
      return;
    }
    if (running) {
      setRunning(false);
    } else {
      if (step >= 5) {
        setStep(0);
      }
      setRunning(true);
    }
  };

  const handlePrevStep = () => {
    setRunning(false);
    setStep((s) => Math.max(0, s - 1));
  };

  const handleNextStep = () => {
    setRunning(false);
    setStep((s) => Math.min(5, s + 1));
  };

  const handleStepJump = (targetStep: number) => {
    setRunning(false);
    setStep(targetStep);
  };

  const isCompleted = step >= 5 && !running;

  return (
    <article className={`design-problem-card is-${problem.accent}${running ? ' is-running' : ''}`}>
      <header className="design-problem-card__header">
        <span className="design-problem-card__index">{data.index}</span>
        <span className="design-problem-card__title">
          <small>
            {problem.family} · {problem.difficulty}
          </small>
          <strong>{problem.title}</strong>
        </span>
        <div className="design-problem-card__controls nodrag">
          <button
            tabIndex={0}
            type="button"
            className="design-problem-card__btn-icon nodrag"
            onClick={handlePrevStep}
            disabled={step <= 0}
            title="Previous step"
            aria-label={`Previous step for ${problem.title}`}
          >
            <ChevronLeftIcon size={13} />
          </button>

          <button
            tabIndex={0}
            type="button"
            className={`design-problem-card__btn-primary nodrag${running ? ' is-active' : ''}`}
            onClick={handlePlayToggle}
            aria-label={
              running
                ? `Pause ${problem.title} animation`
                : isCompleted
                  ? `Replay ${problem.title} animation`
                  : `Run ${problem.title} animation`
            }
          >
            {running ? (
              <>
                <PauseIcon size={12} /> Pause
              </>
            ) : isCompleted ? (
              <>
                <RotateCcwIcon size={12} /> Replay
              </>
            ) : (
              <>
                <PlayIcon size={12} /> Run
              </>
            )}
          </button>

          <button
            tabIndex={0}
            type="button"
            className="design-problem-card__btn-icon nodrag"
            onClick={handleNextStep}
            disabled={step >= 5}
            title="Next step"
            aria-label={`Next step for ${problem.title}`}
          >
            <ChevronRightIcon size={13} />
          </button>
        </div>
      </header>

      <div className={`design-problem-card__body nowheel nodrag${Anim ? ' is-anim' : ''}`}>
        {Anim ? (
          <Anim problem={problem} step={step} running={running} />
        ) : (
          <>
            <DesignIllustration problem={problem} step={step} running={running} />
            <div className="design-problem-card__motion">
              <DesignMiniCanvas problem={problem} step={step} running={running} />
            </div>
          </>
        )}
      </div>

      <footer
        className="design-problem-card__footer nodrag"
        aria-label={`Timeline for ${problem.title}`}
      >
        <div className="design-problem-card__stepper" role="group" aria-label="Step scrubber">
          {CARD_STEPS.map((s) => (
            <button
              tabIndex={0}
              key={s}
              type="button"
              className={`design-problem-card__pip${s === step ? ' is-active' : ''}${s < step ? ' is-visited' : ''}`}
              onClick={() => handleStepJump(s)}
              title={`Jump to step ${s + 1} of 6`}
              aria-label={`Step ${s + 1} of 6`}
              aria-current={s === step ? 'step' : undefined}
            />
          ))}
          <span className="design-problem-card__step-num" aria-hidden="true">
            {step + 1}/6
          </span>
        </div>
      </footer>

      <span className="design-problem-card__progress" aria-hidden="true">
        <span style={{ width: `${((step + 1) / 6) * 100}%` }} />
      </span>
    </article>
  );
}

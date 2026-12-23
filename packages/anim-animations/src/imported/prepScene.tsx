/**
 * Generic ANIMATED scene player for imported prep problems that don't have a
 * hand-built simulator. Every prep problem ships a cinematic `scene` mnemonic,
 * a `visual` (how it runs) and a `memorize` line. This module turns those into
 * a stepped, word-by-word reveal so the canvas player animates them like any
 * other visualization — Scene → How it runs → Memorize → Complexity.
 */
import { ClapperboardIcon, FilmIcon, KeyRoundIcon, TimerIcon } from 'lucide-react';
import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import type { PrepProblem } from './prepTypes';

export interface PrepSceneState {
  p: PrepProblem;
  /** -1 = title hero, 0..2 = the three reveal stages, 3 = complexity. */
  stageIdx: number;
  /** Words revealed so far within the active stage. */
  reveal: number;
}

interface Stage {
  key: 'scene' | 'visual' | 'memorize';
  label: string;
  pick: (p: PrepProblem) => string;
  mono?: boolean;
}

const STAGES: Stage[] = [
  { key: 'scene', label: 'Scene', pick: (p) => p.scene },
  { key: 'visual', label: 'How it runs', pick: (p) => p.visual },
  { key: 'memorize', label: 'Memorize', pick: (p) => p.memorize, mono: true },
];

const CHUNK = 3; // words revealed per frame

function words(s: string): string[] {
  return (s || '').trim().split(/\s+/).filter(Boolean);
}

/** Stepped reveal frames so the player animates the mnemonic beat by beat. */
export function recordScene(p: PrepProblem): Frame<PrepSceneState>[] {
  const frames: Frame<PrepSceneState>[] = [];
  const push = (
    stageIdx: number,
    reveal: number,
    type: string,
    note: string,
    caption: string,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: { p, stageIdx, reveal },
    });

  push(
    -1,
    0,
    'TITLE',
    p.pattern || 'scene',
    `“${p.title}” — picture the scene, watch it run, then lock in the line.`,
  );

  STAGES.forEach((stage, si) => {
    const ws = words(stage.pick(p));
    if (ws.length === 0) return;
    const steps = Math.max(1, Math.ceil(ws.length / CHUNK));
    for (let k = 1; k <= steps; k++) {
      const reveal = Math.min(ws.length, k * CHUNK);
      push(si, reveal, stage.key.toUpperCase(), stage.label, ws.slice(0, reveal).join(' '));
    }
  });

  push(
    STAGES.length,
    0,
    'COMPLEXITY',
    'cost',
    `Runs in ${p.time || '—'} time and ${p.space || '—'} space.`,
    'good',
  );
  return frames;
}

const STAGE_ICON = [ClapperboardIcon, FilmIcon, KeyRoundIcon];

function StageRow({ stage, index, state }: { stage: Stage; index: number; state: PrepSceneState }) {
  const full = words(stage.pick(state.p));
  if (full.length === 0) return null;
  const active = state.stageIdx === index;
  const done = state.stageIdx > index;
  const shown = active ? full.slice(0, state.reveal) : done ? full : [];
  const pending = active ? full.slice(state.reveal) : done ? [] : full;
  const Icon = STAGE_ICON[index] ?? FilmIcon;
  return (
    <div
      className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 transition-colors duration-200"
      style={active ? { background: 'var(--accent-bg)' } : undefined}
    >
      <span
        className={cn(
          'mt-0.5 inline-flex shrink-0 items-center gap-1 font-medium uppercase tracking-wide',
          vizText.xs,
        )}
        style={{ color: active ? 'var(--accent)' : done ? 'var(--good)' : 'var(--text-3)' }}
      >
        <Icon className="h-3 w-3" />
        {stage.label}
      </span>
      <p className={cn('min-w-0 flex-1 leading-snug', stage.mono && 'font-mono', vizText.sm)}>
        {shown.length > 0 ? (
          <span className="text-ink">{shown.join(' ')}</span>
        ) : (
          <span className="text-ink3">{pending.join(' ') || '—'}</span>
        )}
        {active && state.reveal < full.length && (
          <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[1px] animate-pulse bg-accent align-middle" />
        )}
        {pending.length > 0 && active && shown.length > 0 && (
          <span className="text-ink3"> {pending.join(' ')}</span>
        )}
      </p>
    </div>
  );
}

export function SceneView({ frame }: PluginViewProps<PrepSceneState>) {
  const s = frame.state;
  const { p } = s;
  const complexity = s.stageIdx >= STAGES.length;
  const intro = s.stageIdx < 0;

  return (
    <div className="board-area flex max-w-[36rem] flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-0.5">
        <span className={cn('font-semibold text-ink', vizText.base)}>{p.title}</span>
        <span className={cn('text-ink3', vizText.xs)}>{p.topicTitle}</span>
        {p.pattern ? (
          <span
            className={cn('rounded px-1.5 py-px text-ink2', vizText.xs)}
            style={{ background: 'var(--surface-2)' }}
          >
            {p.pattern}
          </span>
        ) : null}
      </div>

      {intro ? (
        <div className="flex items-center gap-2 px-2 py-1.5 text-ink3">
          <ClapperboardIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className={vizText.sm}>Play to reveal the scene →</span>
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          {STAGES.map((stage, i) => (
            <StageRow key={stage.key} stage={stage} index={i} state={s} />
          ))}
        </div>
      )}

      <div
        className={cn(
          'mt-0.5 flex items-center gap-1.5 border-t border-edge/60 px-2 pt-1.5',
          complexity ? 'text-ink' : 'text-ink3',
        )}
      >
        <TimerIcon
          className="h-3 w-3 shrink-0"
          style={{ color: complexity ? 'var(--good)' : undefined }}
        />
        <span className={cn(vizText.xs, 'font-mono')}>
          <span className={complexity ? 'text-ink' : undefined}>{p.time || '—'}</span>
          {' · '}
          <span className={complexity ? 'text-ink' : undefined}>{p.space || '—'}</span>
        </span>
      </div>
    </div>
  );
}

export function SceneInspector({ frame }: InspectorProps<PrepSceneState>) {
  // Guard: this is also the default inspector fallback for simulators that omit
  // their own Inspector, whose frame.state is NOT a PrepSceneState (has no `p`).
  const p = frame?.state?.p;
  if (!frame || !p) return <VizEmpty />;
  const stage = frame.state.stageIdx;
  return (
    <VizInspector>
      <VizStatRow k="topic" v={p.topicTitle} />
      <VizStatRow k="pattern" v={p.pattern || '—'} />
      <VizStatRow
        k="stage"
        v={stage < 0 ? 'intro' : stage >= STAGES.length ? 'complexity' : STAGES[stage]!.label}
      />
      <VizStatRow k="time" v={p.time || '—'} />
      <VizStatRow k="space" v={p.space || '—'} />
      {p.memorize && (
        <details className="mt-2 rounded-md border border-edge bg-panel2/40 px-2 py-1.5">
          <summary className={cn('cursor-pointer', vizText.xs, 'text-ink3')}>Memorize</summary>
          <p className={cn('nodrag mt-1.5 font-mono leading-relaxed text-ink2', vizText.xs)}>
            {p.memorize}
          </p>
        </details>
      )}
      {p.acquired && (
        <details className="mt-1.5 rounded-md border border-edge bg-panel2/40 px-2 py-1.5">
          <summary className={cn('cursor-pointer', vizText.xs, 'text-ink3')}>Acquired</summary>
          <p className={cn('nodrag mt-1.5 leading-relaxed text-ink2', vizText.xs)}>{p.acquired}</p>
        </details>
      )}
    </VizInspector>
  );
}

export function sceneVerdict(frames: Frame<PrepSceneState>[]) {
  const p = frames[0]?.state.p;
  return { ok: true, label: p?.time ? `${p.time}` : 'scene' };
}

import type { CSSProperties } from 'react';
import { CircleCheckBig, type LucideIcon } from 'lucide-react';
import type { ItemKind } from '@/content/types';
import { completionPercent } from '@/lib/utils/completionPercent';
import { cn } from '@/lib/utils/cn';
import { trackAccent } from '@/surfaces/learning/browse/trackColors';
import { LessonMark, ProblemMark } from '@/surfaces/learning/learn/marks/LessonMark';
import type { CourseState, MaterialKind, MaterialTally } from './coursesDashboardModel';

export const MATERIAL_META: Record<
  MaterialKind,
  { label: string; one: string; many: string; verb: string; icon: LucideIcon }
> = {
  learn: { label: 'Learn', one: 'lesson', many: 'lessons', verb: 'Read', icon: LessonMark },
  practice: {
    label: 'Practice',
    one: 'problem',
    many: 'problems',
    verb: 'Solve',
    icon: ProblemMark,
  },
  check: {
    label: 'Check',
    one: 'checkpoint',
    many: 'checkpoints',
    verb: 'Take',
    icon: CircleCheckBig,
  },
};

export const KIND_LABEL: Record<ItemKind, string> = {
  reading: 'Lesson',
  problem: 'Problem',
  quiz: 'Checkpoint',
};

export const STATE_META: Record<CourseState, { label: string; className: string }> = {
  'not-started': { label: 'Not started', className: 'courses-state--idle' },
  'in-progress': { label: 'In progress', className: 'courses-state--active' },
  'review-due': { label: 'Review due', className: 'courses-state--review' },
  completed: { label: 'Completed', className: 'courses-state--done' },
};

/** Track gradient as CSS vars; unknown tracks (packs, More courses) follow the theme accent. */
export function trackAccentStyle(trackId: string | undefined): CSSProperties {
  const accent = trackId ? trackAccent(trackId) : undefined;
  return accent ? ({ '--track-c1': accent.c1, '--track-c2': accent.c2 } as CSSProperties) : {};
}

export function StatePill({ state, className }: { state: CourseState; className?: string }) {
  const meta = STATE_META[state];
  return <span className={cn('courses-state', meta.className, className)}>{meta.label}</span>;
}

export function ProgressRing({
  value,
  size = 44,
  label,
}: {
  value: number;
  size?: number;
  label?: string;
}) {
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = completionPercent(value, 1);
  return (
    <span
      className="courses-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${pct}% complete`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          className="courses-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
        />
        <circle
          className="courses-ring__fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, value)))}
        />
      </svg>
      <span className="courses-ring__value" aria-hidden="true">
        {pct}
        <small>%</small>
      </span>
    </span>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value * 100));
  return (
    <span className={cn('courses-bar', className)} aria-hidden="true">
      <span className="courses-bar__fill" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** One material lane: icon, done/total, and a thin meter. Hidden when the course has none. */
export function MaterialMeter({ kind, tally }: { kind: MaterialKind; tally: MaterialTally }) {
  if (!tally.total) return null;
  const meta = MATERIAL_META[kind];
  const Icon = meta.icon;
  return (
    <span
      className={cn('courses-material', `courses-material--${kind}`)}
      title={`${meta.label}: ${tally.done} of ${tally.total} ${tally.total === 1 ? meta.one : meta.many} done`}
    >
      <span className="courses-material__head">
        <Icon size={12} aria-hidden="true" />
        <span>{meta.label}</span>
        <span className="courses-material__count">
          {tally.done > 0 ? `${tally.done}/` : ''}
          {tally.total}
        </span>
      </span>
      <ProgressBar
        value={tally.total ? tally.done / tally.total : 0}
        className="courses-bar--thin"
      />
    </span>
  );
}

export interface PathSegment {
  id: string;
  title: string;
  /** 0..1 share of the segment's required steps done. */
  value: number;
  /** Relative width; a topic's required steps, so long topics read as long. */
  weight: number;
}

/**
 * A course as its run of topics: one segment per topic, filled by progress.
 * Read-only on cards; with `onSelect`, each segment opens its topic.
 */
export function SegmentedProgress({
  segments,
  onSelect,
  label,
}: {
  segments: readonly PathSegment[];
  onSelect?: (id: string) => void;
  label: string;
}) {
  const total = segments.reduce((sum, segment) => sum + Math.max(1, segment.weight), 0);
  return (
    <span
      className={cn('courses-path', onSelect && 'courses-path--interactive')}
      role={onSelect ? 'group' : undefined}
      aria-label={onSelect ? label : undefined}
      aria-hidden={onSelect ? undefined : true}
    >
      {segments.map((segment, index) => {
        const style = {
          flexGrow: Math.max(1, segment.weight) / total,
          '--path-fill': `${Math.min(100, Math.max(0, segment.value * 100))}%`,
        } as CSSProperties;
        const name = `${String(index + 1).padStart(2, '0')} ${segment.title}, ${completionPercent(segment.value, 1)}% complete`;
        return onSelect ? (
          <button
            key={segment.id}
            type="button"
            className="courses-path__segment"
            style={style}
            title={name}
            aria-label={`Open topic ${name}`}
            onClick={() => onSelect(segment.id)}
          />
        ) : (
          <span key={segment.id} className="courses-path__segment" style={style} title={name} />
        );
      })}
    </span>
  );
}

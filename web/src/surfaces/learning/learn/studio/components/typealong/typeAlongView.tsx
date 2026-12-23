/**
 * Shared VIEW layer for the decomposed type-along canvas.
 *
 * The region nodes (code surface, section labels, live explanation, concept
 * brief, completion summary) are flat React-Flow siblings that each read one
 * {@link TaSession} from the store by id. They must all derive the same view
 * model from that session — the line layout, the semantic sections, the active
 * line/section under the caret, the algorithm brief — so that derivation, plus
 * the render pieces every region shares, lives here in one place. The
 * framework-free helpers live in ./typeAlongViewHelpers.
 *
 * Everything here is presentational; state transitions live in
 * {@link typeAlongSession}.
 */
import { Fragment, memo, useMemo, type ReactNode } from 'react';
import {
  BoxIcon,
  BracesIcon,
  ChevronRightIcon,
  CornerDownLeftIcon,
  CornerUpLeftIcon,
  FlagIcon,
  GitBranchIcon,
  MessageSquareIcon,
  PackageIcon,
  PlayIcon,
  RepeatIcon,
  WorkflowIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isSkippable } from '@linearbits/typealong/typeAlongEngine';
import type { SynType } from '@linearbits/typealong/typeAlongSyntax';
import {
  explainLine,
  type ExplainKind,
  type LineExplain,
} from '@linearbits/typealong/typeAlongExplain';
import {
  sectionize,
  type CodeSection,
  type SectionKind,
} from '@linearbits/typealong/typeAlongSections';
import {
  analyzeAlgorithm,
  type AlgorithmBrief,
  type ConceptGlyph,
} from '@linearbits/typealong/typeAlongConcepts';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import type { TaSession } from '@/store/typealong/typeAlongSession';
import { glyph, toLines, type LineInfo } from './typeAlongViewHelpers';

/** Icon per explanation kind. */
export const EXPLAIN_ICON: Record<ExplainKind, LucideIcon> = {
  package: PackageIcon,
  import: PackageIcon,
  func: BracesIcon,
  for: RepeatIcon,
  while: RepeatIcon,
  foreach: RepeatIcon,
  if: GitBranchIcon,
  elif: GitBranchIcon,
  else: GitBranchIcon,
  return: CornerUpLeftIcon,
  declare: BoxIcon,
  assign: BoxIcon,
  append: BoxIcon,
  call: PlayIcon,
  close: ChevronRightIcon,
  comment: MessageSquareIcon,
  stmt: ChevronRightIcon,
};

/** Icon + short label per section kind — the marker beside each section band. */
export const SECTION_META: Record<SectionKind, { icon: LucideIcon; word: string }> = {
  signature: { icon: BracesIcon, word: 'Signature' },
  guard: { icon: FlagIcon, word: 'Guard' },
  setup: { icon: BoxIcon, word: 'Setup' },
  build: { icon: PackageIcon, word: 'Build' },
  loop: { icon: RepeatIcon, word: 'Loop' },
  traverse: { icon: WorkflowIcon, word: 'Traverse' },
  branch: { icon: GitBranchIcon, word: 'Branch' },
  return: { icon: CornerUpLeftIcon, word: 'Return' },
  update: { icon: BoxIcon, word: 'Update' },
  block: { icon: ChevronRightIcon, word: 'Step' },
};

/** Render a string with `backtick` spans as inline code. */
export function withInlineCode(text: string): ReactNode[] {
  return text.split('`').map((part, i) =>
    i % 2 === 1 ? (
      <code key={i} className="tal-xp-code">
        {part}
      </code>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

/** The derived view model a session's region nodes all read from. */
export interface TypeAlongDerived {
  lines: LineInfo[];
  sections: CodeSection[];
  brief: AlgorithmBrief;
  activeLineIndex: number;
  activeSectionIndex: number;
  activeSection: CodeSection | null;
  activeExplain: LineExplain | null;
  /** Upcoming code is masked (blind mode, not peeking). */
  hidePending: boolean;
  /** The live explanation panel should render. */
  showExplain: boolean;
}

/**
 * Derive the shared view model for one session. Memoized per input so region
 * nodes recompute only when the caret / source / prefs actually change.
 */
export function useTypeAlongDerived(session: TaSession, prefs: TypeAlongPrefs): TypeAlongDerived {
  const { state, inputs, peek } = session;
  const lang = inputs.lang;

  const lines = useMemo(() => toLines(state.source, lang), [state.source, lang]);
  const sections = useMemo(() => sectionize(state.source), [state.source]);
  const brief = useMemo(
    () =>
      analyzeAlgorithm(inputs.reference, {
        ...(inputs.tags ? { tags: inputs.tags } : {}),
        timeLabel: inputs.timeLabel,
        spaceLabel: inputs.spaceLabel,
      }),
    [inputs.reference, inputs.tags, inputs.timeLabel, inputs.spaceLabel],
  );

  const activeLineIndex = useMemo(() => {
    // A finished drill ends on its last line, not the solution's.
    const at = state.done ? Math.max(0, state.end - 1) : state.cursor;
    const idx = lines.findIndex((l) => at >= l.start && at <= l.end);
    return idx === -1 ? (state.done ? lines.length - 1 : 0) : idx;
  }, [lines, state.cursor, state.done, state.end]);

  const activeSectionIndex = useMemo(() => {
    const i = sections.findIndex(
      (s) => activeLineIndex >= s.startLine && activeLineIndex <= s.endLine,
    );
    return i === -1 ? 0 : i;
  }, [sections, activeLineIndex]);
  const activeSection = sections[activeSectionIndex] ?? null;

  const hidePending = prefs.blind && !peek;
  const showExplain = prefs.explain && !(prefs.blind && !peek);
  const activeExplain = useMemo(
    () => (showExplain ? explainLine(lines[activeLineIndex]?.text ?? '') : null),
    [showExplain, lines, activeLineIndex],
  );

  return {
    lines,
    sections,
    brief,
    activeLineIndex,
    activeSectionIndex,
    activeSection,
    activeExplain,
    hidePending,
    showExplain,
  };
}

/** What the code surface needs from a session to paint its lines. */
interface TypeAlongCodeBodyInputs {
  lines: LineInfo[];
  sections: CodeSection[];
  state: Pick<TaSession['state'], 'cursor' | 'done' | 'lastJump' | 'start' | 'end'>;
  activeLineIndex: number;
  activeSectionIndex: number;
  showLineNo: boolean;
  hidePending: boolean;
  weak?: Set<string> | null;
  renderLineNote?: ((lineIndex: number) => ReactNode) | undefined;
  /**
   * Lines a run can start from. Their gutter numbers become start buttons, and
   * the line picker can land on them. Omit when the lines are not the
   * reference's (a stepped section).
   */
  lineTypeable?: readonly boolean[] | null | undefined;
  /** Times each line has been typed through, from the practice record. */
  lineReps?: readonly number[] | null | undefined;
  /** The line picker's span while choosing where to start. */
  pick?: { anchor: number; head: number } | null | undefined;
}

/** One section band's facts, handed to the surface that draws its chrome. */
interface TypeAlongSectionBand {
  section: CodeSection;
  index: number;
  /** The caret is inside this section. */
  active: boolean;
  /** The caret has moved past this section. */
  done: boolean;
  /** The band's code lines, already rendered. */
  lines: ReactNode;
}

/** One code line, memo-friendly — shared by the flat list and the section bands. */
function typeAlongLineRenderer({
  lines,
  state,
  activeLineIndex,
  showLineNo,
  hidePending,
  weak,
  renderLineNote,
  lineTypeable,
  lineReps,
  pick,
}: Omit<TypeAlongCodeBodyInputs, 'sections' | 'activeSectionIndex'>): (li: number) => ReactNode {
  const pickLo = pick ? Math.min(pick.anchor, pick.head) : -1;
  const pickHi = pick ? Math.max(pick.anchor, pick.head) : -1;
  return (li) => {
    const line = lines[li];
    if (!line) return null;
    // Code before a run's first line was not asked for; code after a drill's
    // last line is not asked for. Both stay readable but step back.
    const zone = line.end < state.start ? 'given' : line.start > state.end ? 'outside' : null;
    const pickState = !pick ? 0 : li === pick.head ? 2 : li >= pickLo && li <= pickHi ? 1 : 0;
    const isActive = li === activeLineIndex && !state.done;
    const variant: 'active' | 'typed' | 'pending' = isActive
      ? 'active'
      : state.cursor >= line.end
        ? 'typed'
        : 'pending';
    const doneCount = Math.max(0, Math.min(state.cursor - line.start, line.text.length));
    const caretCol = isActive ? state.cursor - line.start : -1;
    let jumpFrom = -1;
    let jumpTo = -1;
    if (state.lastJump) {
      const from = Math.max(0, state.lastJump.from - line.start);
      const to = Math.min(line.text.length, state.lastJump.to - line.start);
      if (from < to) {
        jumpFrom = from;
        jumpTo = to;
      }
    }
    const codeLine = (
      <TypeLine
        key={li}
        lineNo={li + 1}
        zone={zone}
        startable={!!lineTypeable?.[li]}
        reps={lineReps?.[li] ?? -1}
        pickState={pickState}
        showLineNo={showLineNo}
        text={line.text}
        syn={line.syn}
        comment={line.comment}
        variant={variant}
        caretCol={caretCol}
        doneCount={doneCount}
        jumpFrom={jumpFrom}
        jumpTo={jumpTo}
        hidePending={hidePending}
        weak={weak}
      />
    );
    const note = renderLineNote?.(li);
    return note ? (
      <Fragment key={li}>
        {note}
        {codeLine}
      </Fragment>
    ) : (
      codeLine
    );
  };
}

/**
 * The code surface body: the solution grouped into section bands when it has
 * more than one section, else a flat list. `renderBand` wraps each band's
 * rendered lines in the surface's own chrome (note, echo badge).
 */
export function typeAlongCodeBody(
  inputs: TypeAlongCodeBodyInputs,
  renderBand: (band: TypeAlongSectionBand) => ReactNode,
): { showSectionBands: boolean; codeBody: ReactNode } {
  const { lines, sections, state, activeSectionIndex } = inputs;
  const renderLine = typeAlongLineRenderer(inputs);
  const showSectionBands = sections.length > 1;
  const codeBody = showSectionBands
    ? sections.map((sec, si) => {
        const range: number[] = [];
        for (let li = sec.startLine; li <= sec.endLine; li++) range.push(li);
        return renderBand({
          section: sec,
          index: si,
          active: si === activeSectionIndex && !state.done,
          done: !state.done && state.cursor > (lines[sec.endLine]?.end ?? Infinity),
          lines: <div className="tal-sec__lines">{range.map(renderLine)}</div>,
        });
      })
    : lines.map((_, li) => renderLine(li));
  return { showSectionBands, codeBody };
}

/** A formatted (syntax-coloured) mini snippet — used in the section map cards. */
export const MiniCode = memo(function MiniCode({
  lines,
  maxLines = 6,
}: {
  lines: LineInfo[];
  maxLines?: number;
}) {
  const shown = lines.slice(0, maxLines);
  const overflow = lines.length - shown.length;
  return (
    <div className="tal-map__code">
      {shown.map((line, i) => (
        <div key={i} className="tal-map__code-line">
          {line.text.length === 0
            ? ' '
            : [...line.text].map((ch, k) => (
                <span key={k} className={`tal-syn-${line.syn[k] ?? 'plain'}`}>
                  {ch}
                </span>
              ))}
        </div>
      ))}
      {overflow > 0 && <div className="tal-map__code-more">+{overflow} more</div>}
    </div>
  );
});

/** Tiny inline diagram per concept glyph — brand-neutral, `currentColor` strokes. */
export function ConceptGlyphIcon({
  glyph: g,
  className,
}: {
  glyph: ConceptGlyph;
  className?: string;
}) {
  const p = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (g) {
    case 'graph':
    case 'tree':
      return (
        <svg {...p}>
          <circle cx="12" cy="5" r="2.2" />
          <circle cx="5" cy="18" r="2.2" />
          <circle cx="19" cy="18" r="2.2" />
          <path d="M10.4 6.6 6.4 16M13.6 6.6l4 9.4M7 18h10" />
        </svg>
      );
    case 'queue':
      return (
        <svg {...p}>
          <rect x="3" y="8" width="5" height="8" rx="1" />
          <rect x="9.5" y="8" width="5" height="8" rx="1" />
          <rect x="16" y="8" width="5" height="8" rx="1" />
          <path d="M1.5 12H3M21 12h1.5" />
        </svg>
      );
    case 'stack':
      return (
        <svg {...p}>
          <rect x="6" y="4" width="12" height="4.5" rx="1" />
          <rect x="6" y="9.75" width="12" height="4.5" rx="1" />
          <rect x="6" y="15.5" width="12" height="4.5" rx="1" />
        </svg>
      );
    case 'array':
      return (
        <svg {...p}>
          <rect x="2.5" y="9" width="19" height="6" rx="1" />
          <path d="M8 9v6M14 9v6" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M9.3 4v16M14.6 4v16M4 9.3h16M4 14.6h16" />
        </svg>
      );
    case 'hashmap':
      return (
        <svg {...p}>
          <circle cx="6" cy="8" r="2" />
          <path d="M8 8h4l2 3h6" />
          <rect x="16" y="14" width="5" height="5" rx="1" />
          <path d="M12 8v6" />
        </svg>
      );
    case 'twoptr':
      return (
        <svg {...p}>
          <path d="M3 12h18" />
          <path d="M7 8l-3 4 3 4M17 8l3 4-3 4" />
        </svg>
      );
    case 'window':
      return (
        <svg {...p}>
          <rect x="2.5" y="9" width="19" height="6" rx="1" />
          <path d="M8.5 6v12M15.5 6v12" strokeWidth={2.2} />
        </svg>
      );
    case 'binary':
      return (
        <svg {...p}>
          <path d="M3 12h18" />
          <path d="M3 9v6M21 9v6" />
          <path d="M12 8v8" strokeWidth={2.2} />
        </svg>
      );
    case 'dp':
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M9.3 4v16M14.6 4v16M4 9.3h16M4 14.6h16" />
          <rect
            x="4.6"
            y="4.6"
            width="4.4"
            height="4.4"
            fill="currentColor"
            stroke="none"
            opacity="0.35"
          />
        </svg>
      );
    case 'heap':
      return (
        <svg {...p}>
          <path d="M12 3 3 20h18L12 3Z" />
          <path d="M12 3v17M7.5 11.5h9" />
        </svg>
      );
    case 'linkedlist':
      return (
        <svg {...p}>
          <rect x="2" y="9.5" width="6" height="5" rx="1" />
          <rect x="16" y="9.5" width="6" height="5" rx="1" />
          <path d="M8 12h5l3 0M14 10l2 2-2 2" />
        </svg>
      );
    case 'recursion':
      return (
        <svg {...p}>
          <path d="M8 6h6a4 4 0 0 1 0 8H6" />
          <path d="M8.5 3.5 5.5 6l3 2.5" />
          <circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'sort':
      return (
        <svg {...p}>
          <path d="M5 20V14M12 20V9M19 20V4" strokeWidth={2.2} />
        </svg>
      );
    case 'math':
      return (
        <svg {...p}>
          <path d="M5 4h14L11 12l8 8H5" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5 15 9M9 15l-2.5 2.5" />
        </svg>
      );
  }
}

/**
 * Inactive lines keep syntax colour without a DOM node per character.
 */
function paintSynRuns(text: string, syn: SynType[], stateClass: string): ReactNode {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const kind = syn[i] ?? 'plain';
    let j = i + 1;
    while (j < text.length && (syn[j] ?? 'plain') === kind) j++;
    out.push(
      <span key={i} className={cn(`tal-syn-${kind}`, stateClass)}>
        {text.slice(i, j)}
      </span>,
    );
    i = j;
  }
  return out;
}

/**
 * One rendered code line. Memoized on primitive props so only the line(s) the
 * caret touches re-render. In blind mode, upcoming glyphs are masked to a dot.
 */
const TypeLine = memo(function TypeLine({
  lineNo,
  zone,
  startable,
  reps,
  pickState,
  showLineNo = true,
  text,
  syn,
  variant,
  caretCol,
  doneCount,
  jumpFrom,
  jumpTo,
  hidePending,
  weak,
  comment,
}: {
  lineNo: number;
  /** Outside the run: before its first line, or after a drill's last. */
  zone: 'given' | 'outside' | null;
  /** The gutter number starts a run on this line. */
  startable: boolean;
  /** Times this line has been typed through; -1 when unknown. */
  reps: number;
  /** Line picker: 0 = not picked, 1 = inside the picked span, 2 = the picker's line. */
  pickState: 0 | 1 | 2;
  /** When false, the gutter is omitted (pref: lineNumbers). */
  showLineNo?: boolean;
  text: string;
  syn: SynType[];
  /** Per-character comment auto-skip mask (same length as text). */
  comment?: boolean[];
  variant: 'active' | 'typed' | 'pending';
  caretCol: number;
  doneCount: number;
  jumpFrom: number;
  jumpTo: number;
  hidePending: boolean;
  /** The learner's weak keys — pending occurrences get a subtle underline. */
  weak?: Set<string> | null | undefined;
}) {
  const caretAtEol = variant === 'active' && caretCol === text.length;
  const heat = reps < 0 ? undefined : Math.min(reps, 3);
  return (
    <div
      className={cn(
        'tal-line',
        !showLineNo && 'tal-line--no-gutter',
        variant === 'active' && 'tal-line--active',
        variant === 'typed' && 'tal-line--typed',
        zone && `tal-line--${zone}`,
        pickState > 0 && 'tal-line--picked',
        pickState === 2 && 'tal-line--pick-head',
      )}
      data-line={lineNo - 1}
      data-reps={heat}
    >
      {showLineNo &&
        (startable ? (
          // Pointer shortcut only: the surface is the textbox, and the line
          // picker (⌘/Ctrl+G) is the keyboard path to the same start.
          <button
            type="button"
            tabIndex={-1}
            className="tal-gutter tal-gutter--start text-ink3"
            data-start-line={lineNo - 1}
            aria-label={`Start typing from line ${lineNo}`}
            title={
              reps > 0
                ? `Typed ${reps}× — start typing from line ${lineNo}`
                : `Start typing from line ${lineNo}`
            }
          >
            <span className="tal-gutter__no">{lineNo}</span>
            <PlayIcon className="tal-gutter__go" aria-hidden />
          </button>
        ) : (
          <span className="tal-gutter text-ink3">{lineNo}</span>
        ))}
      <code className="tal-code">
        {text.length === 0 ? (
          <span className="tal-ch--pending">{glyph(' ')}</span>
        ) : variant === 'active' && !hidePending && jumpFrom < 0 && !weak?.size ? (
          <>
            {caretCol > 0
              ? paintSynRuns(text.slice(0, caretCol), syn.slice(0, caretCol), 'tal-ch--done')
              : null}
            {caretCol < text.length ? (
              <span className={cn(`tal-syn-${syn[caretCol] ?? 'plain'}`, 'tal-ch--caret')}>
                {glyph(text[caretCol]!)}
              </span>
            ) : null}
            {caretCol + 1 < text.length
              ? paintSynRuns(text.slice(caretCol + 1), syn.slice(caretCol + 1), 'tal-ch--pending')
              : null}
          </>
        ) : variant !== 'active' && !hidePending && jumpFrom < 0 && !weak?.size ? (
          paintSynRuns(text, syn, variant === 'typed' ? 'tal-ch--done' : 'tal-ch--pending')
        ) : (
          [...text].map((ch, k) => {
            const isCaret = variant === 'active' && k === caretCol;
            const isTyped = k < doneCount;
            const autoskip = !isCaret && !isTyped && (isSkippable(ch) || !!comment?.[k]);
            const settled = isTyped || autoskip;
            const isJumped = k >= jumpFrom && k < jumpTo;
            const masked = hidePending && !isCaret && !isTyped;
            const isWeak = !isCaret && !settled && !masked && !!weak?.has(ch);
            return (
              <span
                key={k}
                className={cn(
                  `tal-syn-${syn[k] ?? 'plain'}`,
                  isCaret ? 'tal-ch--caret' : settled ? 'tal-ch--done' : 'tal-ch--pending',
                  autoskip && !masked && 'tal-ch--autoskip',
                  isJumped && 'tal-ch--jumped',
                  masked && 'tal-ch--masked',
                  isWeak && 'tal-ch--weak',
                )}
              >
                {masked && ch !== ' ' && ch !== '\t' ? '·' : glyph(ch)}
              </span>
            );
          })
        )}
        {caretAtEol && (
          <span className="tal-ch--caret tal-ch--eol" aria-hidden>
            <CornerDownLeftIcon className="inline h-3 w-3" />
          </span>
        )}
      </code>
    </div>
  );
});

/** Streak meter — fills within each 25-combo band; escalating tier colour. In
 * calm mode the tier is clamped to the lowest ('cool') so it never escalates. */
export function ComboMeter({ combo, calm = false }: { combo: number; calm?: boolean }) {
  const pct = combo <= 0 ? 0 : (combo % 25 === 0 ? 25 : combo % 25) * 4;
  const tier = calm
    ? 'cool'
    : combo >= 50
      ? 'hot'
      : combo >= 25
        ? 'warm'
        : combo >= 10
          ? 'lit'
          : 'cool';
  return (
    <div className="tal-combo-meter" data-tier={tier} aria-hidden>
      <div className="tal-combo-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

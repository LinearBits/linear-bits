/**
 * ta-customize — the single "Customize" surface. Every togglable feature lives
 * here (grouped, collapsible) so the footer stays clean: the scattered
 * Blind/Sound/Explain/Zen buttons and all 20 feature toggles collapse into one
 * gear popover. Rows are declared as data (see GROUPS) and rendered generically
 * as pill switches, segmented enums, or a compact stepper. Every write goes
 * through patchPrefs; a "Reset" link restores DEFAULT_PREFS. Closes on outside
 * click or Escape, mirroring the Sections/Concepts/Help popovers.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { LockIcon, RotateCcwIcon, Settings2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useDismissOnOutside } from '../../hooks/useDismissOnOutside';
import { patchPrefs, useTypeAlongPrefs } from '@/store/typealong/typeAlongSession';
import {
  defaultPrefs,
  PACE_TARGET_MAX,
  PACE_TARGET_MIN,
  type TypeAlongPrefs,
} from '@/store/typealong/typeAlongStats';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';

type PrefKey = keyof TypeAlongPrefs;

interface RowBase {
  field: PrefKey;
  label: string;
  hint?: string;
  /** Only shown when this predicate holds (e.g. a dependent stepper). */
  when?: (p: TypeAlongPrefs) => boolean;
}
type Row =
  | (RowBase & { kind: 'toggle' })
  | (RowBase & { kind: 'seg'; options: { value: string | number; label: string }[] })
  | (RowBase & { kind: 'step'; min: number; max: number; step: number; unit?: string });

interface Group {
  title: string;
  rows: Row[];
}

const GROUPS: Group[] = [
  {
    title: 'Focus & readability',
    rows: [
      {
        kind: 'seg',
        field: 'focusSpotlight',
        label: 'Focus spotlight',
        hint: 'Dim all but the line you are on',
        options: [
          { value: 0, label: 'Off' },
          { value: 1, label: 'Line' },
          { value: 2, label: '+ Context' },
        ],
      },
      {
        kind: 'seg',
        field: 'readingMode',
        label: 'Reading comfort',
        hint: 'Spacing tuned for legibility',
        options: [
          { value: 'default', label: 'Default' },
          { value: 'dyslexic', label: 'Dyslexic' },
          { value: 'wideMono', label: 'Wide' },
        ],
      },
      {
        kind: 'toggle',
        field: 'contrastBoost',
        label: 'High contrast',
        hint: 'AA-contrast syntax colors',
      },
      {
        kind: 'seg',
        field: 'caretStyle',
        label: 'Caret',
        options: [
          { value: 'bar', label: 'Bar' },
          { value: 'block', label: 'Block' },
          { value: 'underline', label: 'Under' },
          { value: 'ring', label: 'Ring' },
        ],
      },
      {
        kind: 'toggle',
        field: 'explain',
        label: 'Line explanations',
        hint: 'Live per-line anatomy',
      },
      {
        kind: 'toggle',
        field: 'sectionNotes',
        label: 'In-code notes',
        hint: 'Line notes with a glyph for what each line does; section summaries elsewhere',
      },
      {
        kind: 'toggle',
        field: 'lineNumbers',
        label: 'Line numbers',
        hint: 'Gutter numbers beside each line',
      },
      { kind: 'toggle', field: 'zen', label: 'Zen focus', hint: 'Just you and the code' },
    ],
  },
  {
    title: 'Pacing & feedback',
    rows: [
      {
        kind: 'seg',
        field: 'ghostPacer',
        label: 'Ghost pacer',
        hint: 'Race a translucent pacer',
        options: [
          { value: 'off', label: 'Off' },
          { value: 'pb', label: 'Best' },
          { value: 'target', label: 'Target' },
        ],
      },
      {
        kind: 'step',
        field: 'paceTargetWpm',
        label: 'Target WPM',
        min: PACE_TARGET_MIN,
        max: PACE_TARGET_MAX,
        step: 5,
        unit: '',
        when: (p) => p.ghostPacer === 'target',
      },
      {
        kind: 'toggle',
        field: 'liveGraph',
        label: 'Live WPM graph',
        hint: 'Sparkline in the header',
      },
      {
        kind: 'toggle',
        field: 'pbProjection',
        label: 'On-pace pill',
        hint: 'Projected finish vs your best',
      },
      {
        kind: 'toggle',
        field: 'consistency',
        label: 'Consistency dial',
        hint: 'How even your rhythm is',
      },
      {
        kind: 'toggle',
        field: 'confidenceRibbon',
        label: 'Clean-lines streak',
        hint: 'Count perfect lines, not misses',
      },
    ],
  },
  {
    title: 'Gamification',
    rows: [
      {
        kind: 'toggle',
        field: 'sectionFx',
        label: 'Section bloom',
        hint: 'Celebrate finishing a section',
      },
      {
        kind: 'seg',
        field: 'cueMode',
        label: 'Feedback',
        hint: 'How cues reach you',
        options: [
          { value: 'sound', label: 'Sound' },
          { value: 'visual', label: 'Visual' },
          { value: 'announce', label: 'Spoken' },
          { value: 'silent', label: 'Silent' },
        ],
      },
      {
        kind: 'seg',
        field: 'soundPack',
        label: 'Sound pack',
        options: [
          { value: 'off', label: 'Off' },
          { value: 'mech', label: 'Mech' },
          { value: 'chip', label: 'Chip' },
          { value: 'soft', label: 'Soft' },
        ],
        when: (p) => p.cueMode === 'sound',
      },
    ],
  },
  {
    title: 'Learning',
    rows: [
      {
        kind: 'seg',
        field: 'nextKeyHint',
        label: 'Next-key hint',
        hint: 'Nudge only when you pause',
        options: [
          { value: 'off', label: 'Off' },
          { value: 'glow', label: 'Glow' },
          { value: 'glow+note', label: '+ Note' },
        ],
      },
      {
        kind: 'toggle',
        field: 'weakKeys',
        label: 'Weak-key coach',
        hint: 'Flag your fumble-prone keys',
      },
      {
        kind: 'toggle',
        field: 'safetyNet',
        label: 'Safety net',
        hint: 'Reveal a key after 3 misses',
      },
      {
        kind: 'toggle',
        field: 'shapeMap',
        label: 'Algorithm shape',
        hint: 'Control-flow map in Concepts',
      },
      { kind: 'toggle', field: 'blind', label: 'Blind recall', hint: 'Hide upcoming code' },
    ],
  },
  {
    title: 'Accessibility & calm',
    rows: [
      {
        kind: 'toggle',
        field: 'stillMode',
        label: 'Still (no motion)',
        hint: 'Swap every animation for a calm cue',
      },
      {
        kind: 'seg',
        field: 'calmHud',
        label: 'HUD pressure',
        options: [
          { value: 'off', label: 'Full' },
          { value: 'gentle', label: 'Gentle' },
          { value: 'calm', label: 'Calm' },
        ],
      },
      {
        kind: 'toggle',
        field: 'commandPalette',
        label: 'Command palette',
        hint: '⌘K / Ctrl-K to run anything',
      },
      { kind: 'toggle', field: 'minimap', label: 'Section minimap', hint: 'A map of the solution' },
    ],
  },
];

function set(field: PrefKey, value: unknown): void {
  patchPrefs({ [field]: value } as Partial<TypeAlongPrefs>);
}

/**
 * Panel-layout prefs this popover does NOT expose — set by the guide/rail drag
 * handles and the rail tabs elsewhere. Reset must leave them alone so it can't
 * silently discard the learner's column sizing. (paceTargetWpm is excluded here
 * because it IS exposed as a stepper, so Reset should restore it.)
 */
const LAYOUT_KEYS: PrefKey[] = ['railTab', 'railWidth', 'guideWidth', 'flow'];

/** Restore only the options this popover controls, preserving panel layout. */
function resetOptions(): void {
  const patch: Partial<TypeAlongPrefs> = { ...defaultPrefs() };
  for (const k of LAYOUT_KEYS) delete patch[k];
  patchPrefs(patch);
}

// `sectionNotes` is not here: the same pref shows memory room cues, which stay
// open to everyone, so it locks only where this source has none (as the header
// and snippet toggles do).
const PRO_INSIGHT_PREFS = new Set<PrefKey>(['explain', 'shapeMap', 'minimap']);

function RowView({
  row,
  prefs,
  codeInsightsAllowed,
  sectionNotesLocked,
  planName,
  onRequestCodeInsights,
}: {
  row: Row;
  prefs: TypeAlongPrefs;
  codeInsightsAllowed: boolean;
  sectionNotesLocked: boolean;
  planName: string;
  onRequestCodeInsights: () => void;
}) {
  if (row.when && !row.when(prefs)) return null;
  const value = prefs[row.field];
  const locked =
    row.field === 'sectionNotes'
      ? sectionNotesLocked
      : PRO_INSIGHT_PREFS.has(row.field) && !codeInsightsAllowed;

  if (row.kind === 'toggle') {
    const on = !locked && value === true;
    return (
      <div className="tal-cz__row">
        <span className="tal-cz__text">
          <span className="tal-cz__label">
            {row.label} {locked ? <LockIcon className="inline h-3 w-3" aria-hidden /> : null}
          </span>
          {row.hint && <span className="tal-cz__hint">{row.hint}</span>}
        </span>
        <button
          tabIndex={0}
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={locked ? `${row.label} with ${planName}` : row.label}
          className={cn('tal-cz__switch', on && 'tal-cz__switch--on')}
          onClick={() => (locked ? onRequestCodeInsights() : set(row.field, !on))}
        >
          <span className="tal-cz__knob" />
        </button>
      </div>
    );
  }

  if (row.kind === 'step') {
    const val = typeof value === 'number' ? value : row.min;
    const clamp = (n: number) => Math.min(row.max, Math.max(row.min, n));
    return (
      <div className="tal-cz__row">
        <span className="tal-cz__text">
          <span className="tal-cz__label">{row.label}</span>
          {row.hint && <span className="tal-cz__hint">{row.hint}</span>}
        </span>
        <span className="tal-cz__step" role="group" aria-label={row.label}>
          <button
            tabIndex={0}
            type="button"
            className="tal-cz__step-btn"
            aria-label={`Decrease ${row.label}`}
            aria-disabled={val <= row.min}
            onClick={() => set(row.field, clamp(val - row.step))}
          >
            −
          </button>
          <span className="tal-cz__step-val" aria-live="polite">
            {val}
            {row.unit}
          </span>
          <button
            tabIndex={0}
            type="button"
            className="tal-cz__step-btn"
            aria-label={`Increase ${row.label}`}
            aria-disabled={val >= row.max}
            onClick={() => set(row.field, clamp(val + row.step))}
          >
            +
          </button>
        </span>
      </div>
    );
  }

  // Segmented enum.
  return (
    <div className="tal-cz__row tal-cz__row--seg">
      <span className="tal-cz__text">
        <span className="tal-cz__label">{row.label}</span>
        {row.hint && <span className="tal-cz__hint">{row.hint}</span>}
      </span>
      <span className="tal-cz__seg" role="group" aria-label={row.label}>
        {row.options.map((o) => {
          const on = value === o.value;
          return (
            <button
              tabIndex={0}
              key={String(o.value)}
              type="button"
              aria-pressed={on}
              className={cn('tal-cz__seg-opt', on && 'tal-cz__seg-opt--on')}
              onClick={() => set(row.field, o.value)}
            >
              {o.label}
            </button>
          );
        })}
      </span>
    </div>
  );
}

export function TypeAlongCustomize({
  compact = false,
  sectionNotesLocked,
}: {
  /** Icon-only trigger for the densified header HUD. */
  compact?: boolean;
  /**
   * Whether the in-code notes toggle is locked: only when code insights are
   * closed AND this source has no memory room cues. Defaults to the plan alone.
   */
  sectionNotesLocked?: boolean;
} = {}) {
  const prefs = useTypeAlongPrefs();
  const codeInsights = useProCodeInsights();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  useDismissOnOutside(open, rootRef, close);

  // How many non-default features are active, for a subtle "on" badge.
  const activeCount = useMemo(() => countNonDefault(prefs), [prefs]);

  return (
    <div className="tal-cz tal-cz--below" ref={rootRef}>
      <Tooltip label="Customize — toggles for every feature">
        <button
          tabIndex={0}
          type="button"
          className={cn('tal-ctl', compact && 'tal-ctl--icon', open && 'tal-ctl--on')}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Customize the drill — toggles for every feature"
          onClick={() => setOpen((o) => !o)}
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          <Settings2Icon className="h-3.5 w-3.5" />
          {!compact && <span>Customize</span>}
          {activeCount > 0 && <span className="tal-cz__badge">{activeCount}</span>}
        </button>
      </Tooltip>

      {open && (
        <div className="tal-cz__pop" role="dialog" aria-modal="false" aria-label="Customize">
          <div className="tal-cz__pop-head">
            <span className="tal-cz__pop-title">Customize</span>
            <Tooltip label="Reset every option to its default">
              <button
                tabIndex={0}
                type="button"
                className="tal-cz__reset"
                aria-label="Reset every option to its default"
                onClick={resetOptions}
              >
                <RotateCcwIcon className="h-3 w-3" aria-hidden /> Reset
              </button>
            </Tooltip>
          </div>
          <div className="tal-cz__groups">
            {GROUPS.map((g, gi) => (
              <details key={g.title} className="tal-cz__group" open={gi === 0}>
                <summary className="tal-cz__group-head">{g.title}</summary>
                <div className="tal-cz__group-body">
                  {g.rows.map((row) => (
                    <RowView
                      key={String(row.field)}
                      row={row}
                      prefs={prefs}
                      codeInsightsAllowed={codeInsights.allowed}
                      sectionNotesLocked={sectionNotesLocked ?? !codeInsights.allowed}
                      planName={codeInsights.planName}
                      onRequestCodeInsights={codeInsights.requestAccess}
                    />
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Count how many prefs differ from their default — a gentle "features on" cue. */
function countNonDefault(prefs: TypeAlongPrefs): number {
  const d = defaultPrefs();
  const skip = new Set<PrefKey>([...LAYOUT_KEYS, 'paceTargetWpm']);
  let n = 0;
  for (const key of Object.keys(d) as PrefKey[]) {
    if (skip.has(key)) continue;
    if (prefs[key] !== d[key]) n++;
  }
  return n;
}

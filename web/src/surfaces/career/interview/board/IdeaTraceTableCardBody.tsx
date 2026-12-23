/**
 * Trace table card — a step-by-step variable inspector for algorithm
 * pair-programming, interviews and whiteboarding.
 *
 * Rows are content (one undo step per edit, edited inline after double-click);
 * the highlighted step is walkthrough state the room shares outside undo.
 */
import { memo, useEffect, useRef } from 'react';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { countLabel } from '@/lib/utils/plural';
import {
  ClipboardCopyIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  TableIcon,
  Trash2Icon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import {
  AlgoButton,
  AlgoEmpty,
  AlgoFar,
  AlgoInput,
  AlgoTabs,
  commitJsonMeta,
  commitMeta,
  readJsonListSafe,
} from './ideaAlgorithmKit';
import { ideaRowFlagKey, isIdeaRowKey, type IdeaNote } from './ideaBoardDocument';
import { blurLeavesCard, focusCard, useSharedNoteMeta } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect } from './IdeaSettingsControls';

interface TraceRow {
  id: string;
  line: number;
  vars: string;
  condition: string;
  result: string;
  /** The id is the row's own (stored), not a stand-in for an old id-less row. */
  stored?: boolean;
}

type TraceField = 'vars' | 'condition' | 'result';

const MAX_ROWS = 40;

const row = (id: string, line: number, vars: string, condition: string, result: string) => ({
  id,
  line,
  vars,
  condition,
  result,
});

const PRESET_TRACES: Record<string, { title: string; short: string; rows: TraceRow[] }> = {
  'three-sum': {
    title: '3Sum Two Pointers',
    short: '3Sum',
    rows: [
      row(
        'p1',
        4,
        'i=0, L=1, R=5 (nums=[-4, -1, -1, 0, 1, 2])',
        'sum = -4 + -1 + 2 = -3 < 0',
        'Advance L (L=2)',
      ),
      row('p2', 6, 'i=0, L=2, R=5', 'sum = -4 + -1 + 2 = -3 < 0', 'Advance L (L=3)'),
      row('p3', 6, 'i=0, L=3, R=5', 'sum = -4 + 0 + 2 = -2 < 0', 'Advance L (L=4)'),
      row(
        'p4',
        8,
        'i=1, L=2, R=5 (nums[1]=-1)',
        'sum = -1 + -1 + 2 = 0 == Target',
        'Triplet found: [-1, -1, 2]!',
      ),
      row(
        'p5',
        10,
        'i=1, L=3, R=4',
        'sum = -1 + 0 + 1 = 0 == Target',
        'Triplet found: [-1, 0, 1]!',
      ),
    ],
  },
  'binary-search': {
    title: 'Binary Search (Target=7)',
    short: 'Binary',
    rows: [
      row(
        'p1',
        3,
        'low=0, high=6, mid=3 (nums[3]=5)',
        '5 < 7 (target in right half)',
        'low = mid + 1 = 4',
      ),
      row(
        'p2',
        5,
        'low=4, high=6, mid=5 (nums[5]=8)',
        '8 > 7 (target in left half)',
        'high = mid - 1 = 4',
      ),
      row('p3', 7, 'low=4, high=4, mid=4 (nums[4]=7)', '7 == 7 (Match!)', 'Return index 4'),
    ],
  },
  kadane: {
    title: "Kadane's Algorithm",
    short: 'Kadane',
    rows: [
      row(
        'p1',
        3,
        'num=-2, current_max=-2, global_max=-2',
        'Start loop',
        'Initialize with nums[0]',
      ),
      row('p2', 4, 'num=1, current_max=max(1, -2+1)=1', '1 > -1', 'global_max = 1'),
      row('p3', 4, 'num=-3, current_max=max(-3, 1-3)=-2', '-2 < 1', 'global_max stays 1'),
      row('p4', 5, 'num=4, current_max=max(4, -2+4)=4', '4 > 1', 'global_max = 4'),
    ],
  },
};

const PRESET_OPTIONS = Object.entries(PRESET_TRACES).map(([value, preset]) => ({
  value,
  label: preset.short,
}));

/** A preset by a key peers write: own keys only, never `constructor` or `__proto__`. */
const presetFor = (key: string) => (hasOwn(PRESET_TRACES, key) ? PRESET_TRACES[key] : undefined);

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function readPreset(note: IdeaNote): string {
  const preset = note.meta.tracePreset;
  return typeof preset === 'string' && preset ? preset : 'three-sum';
}

/**
 * The card's rows; older boards stored `step`/`passed` and no ids. Ids come
 * back unique (a peer's duplicates, or an `r1` fallback beside a real `r1`),
 * so an edit or delete hits one row and React keys never clash.
 */
function readTraceRows(note: IdeaNote): TraceRow[] {
  const fallback = presetFor(readPreset(note))?.rows ?? PRESET_TRACES['three-sum']!.rows;
  const raw = readJsonListSafe<Record<string, unknown>>(
    note.meta.traceRows,
    fallback as unknown as Record<string, unknown>[],
    (item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null,
  );
  const taken = new Set<string>();
  return raw.slice(0, MAX_ROWS).map((item, index) => {
    const own = typeof item.id === 'string' && item.id ? item.id : '';
    const base = own || `r${index}`;
    let id = base;
    for (let copy = 2; taken.has(id); copy++) id = `${base}-${copy}`;
    taken.add(id);
    // A step edited on its own lives in its `row-<id>` key, over the list's copy.
    const stored = !!own && id === own;
    const edit = stored ? rowEdit(note, id) : null;
    const source = edit ?? item;
    return {
      id,
      line: typeof source.line === 'number' && Number.isFinite(source.line) ? source.line : 1,
      vars: text(source.vars),
      condition: text(source.condition),
      result: text(source.result),
      stored,
    };
  });
}

/** A step's own edit (`row-<id>`), when there is a valid one. */
function rowEdit(note: IdeaNote, id: string): Record<string, unknown> | null {
  const key = ideaRowFlagKey(id);
  const raw = key ? note.meta[key] : undefined;
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A step as its own key holds it (no id, no bookkeeping). */
const rowJson = (row: TraceRow) =>
  JSON.stringify({ line: row.line, vars: row.vars, condition: row.condition, result: row.result });

/** Clears the step keys of `rows` (they go with their rows, or a new trace). */
function clearedSteps(rows: readonly TraceRow[]): Record<string, null> {
  const patch: Record<string, null> = {};
  for (const row of rows) {
    const key = row.stored ? ideaRowFlagKey(row.id) : null;
    if (key) patch[key] = null;
  }
  return patch;
}

const markdownCell = (value: unknown) => {
  const str = typeof value === 'string' ? value : String(value ?? '');
  return str.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
};

/** The trace as a Markdown table, for a doc, a PR or a chat. */
export function traceMarkdown(note: IdeaNote): string {
  return [
    '| # | Line | Variables | Condition | Action |',
    '| --- | --- | --- | --- | --- |',
    ...readTraceRows(note).map(
      (item, index) =>
        `| ${index + 1} | L${item.line} | ${[item.vars, item.condition, item.result]
          .map(markdownCell)
          .join(' | ')} |`,
    ),
  ].join('\n');
}

/** What one step's own key may hold (the board caps row keys at 2000 characters). */
const ROW_TEXT_LIMIT = 2000;

const isIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function writeRows(props: IdeaNodeBodyProps, rows: TraceRow[], extra = {}) {
  const list = rows.map(({ stored: _stored, ...row }) => row);
  return commitJsonMeta(props, 'traceRows', list, { tracePreset: 'custom', ...extra });
}

/** Cards whose new blank step should take the keyboard once its row renders. */
const focusNewStep = new Set<string>();

/** A blank step after the last one, made current and opened for editing. */
function addTraceRow(props: IdeaNodeBodyProps) {
  const rows = readTraceRows(props.note);
  if (rows.length >= MAX_ROWS) {
    props.env.notify(`A trace holds up to ${MAX_ROWS} steps`);
    return;
  }
  const next: TraceRow = {
    id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    line: rows.at(-1)?.line ?? 1,
    vars: '',
    condition: '',
    result: '',
  };
  if (writeRows(props, [...rows, next], { activeStep: rows.length })) {
    focusNewStep.add(props.note.id);
    props.setEditing(true);
  }
}

function loadPreset(props: IdeaNodeBodyProps, key: string) {
  const preset = presetFor(key);
  if (!preset) return;
  // Every step key goes, leftovers included: they would rewrite the new trace's steps.
  const cleared: Record<string, null> = {};
  for (const name of Object.keys(props.note.meta)) if (isIdeaRowKey(name)) cleared[name] = null;
  commitJsonMeta(props, 'traceRows', preset.rows, {
    tracePreset: key,
    activeStep: 0,
    ...cleared,
  });
}

const RESULT_HIT = /found|return|match/i;

const IdeaTraceTableCardBody = memo(function IdeaTraceTableCardBody(props: IdeaNodeBodyProps) {
  const { note, board, editing, setEditing, far } = props;
  const rows = readTraceRows(note);
  const preset = readPreset(note);
  const [storedStep, setStep] = useSharedNoteMeta(note, board, 'activeStep', 0, isIndex);
  const activeStep = Math.min(storedStep, Math.max(0, rows.length - 1));
  const canEdit = board.canEdit;
  const edit = editing && canEdit;
  const rootRef = useRef<HTMLDivElement>(null);

  // A step just added (from the card or its menus) opens with its first field focused.
  useEffect(() => {
    if (!edit || !focusNewStep.has(note.id)) return;
    focusNewStep.delete(note.id);
    rootRef.current
      ?.querySelector<HTMLInputElement>('tbody tr:last-child input[aria-label$="variables"]')
      ?.focus({ preventScroll: true });
  }, [edit, note.id, rows.length]);

  if (far) {
    return (
      <AlgoFar
        icon={TableIcon}
        title={rows.length ? `Step ${activeStep + 1} of ${rows.length}` : 'No steps'}
        detail={presetFor(preset)?.title ?? 'Custom trace'}
      />
    );
  }

  // One step's edit goes to its own key, so two people filling different steps
  // both land; an old id-less step first gets its id through the list.
  const updateRow = (id: string, patch: Partial<TraceRow>) => {
    const row = rows.find((item) => item.id === id);
    const key = row?.stored ? ideaRowFlagKey(id) : null;
    if (row && key) {
      const freshEdit = rowEdit(note, id);
      const merged = { ...row, ...(freshEdit as Partial<TraceRow>), ...patch };
      const json = rowJson(merged);
      if (json.length > ROW_TEXT_LIMIT) {
        props.env.notify('This step is too long — shorten it first');
        return false;
      }
      commitMeta(board, note.id, { [key]: json, tracePreset: 'custom' });
      return true;
    }
    return writeRows(
      props,
      rows.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const deleteRow = (id: string) => {
    const gone = rows.filter((item) => item.id === id);
    const next = rows.filter((item) => item.id !== id);
    writeRows(props, next, {
      activeStep: Math.min(activeStep, Math.max(0, next.length - 1)),
      ...clearedSteps(gone),
    });
  };

  const addRow = () => addTraceRow(props);
  const toggleEdit = () => {
    setEditing(!edit);
    if (edit) focusCard(rootRef.current);
  };

  const field = (item: TraceRow, key: TraceField, label: string, step: number) =>
    edit ? (
      <AlgoInput
        label={`Step ${step} ${label}`}
        value={item[key]}
        mono={key !== 'result'}
        placeholder={label}
        onCommit={(value) => updateRow(item.id, { [key]: value })}
      />
    ) : (
      item[key] || <span className="idea-algo__muted">—</span>
    );

  return (
    <div
      ref={rootRef}
      className="idea-algo idea-trace"
      data-editing={edit || undefined}
      // Esc in any step field saves it and leaves edit mode; so does focus leaving the card.
      onKeyDown={(event) => {
        if (!edit || event.key !== 'Escape') return;
        event.preventDefault();
        setEditing(false);
        focusCard(event.currentTarget);
      }}
      onBlur={(event) => {
        if (edit && blurLeavesCard(event)) setEditing(false);
      }}
    >
      <div className="idea-algo__bar">
        <AlgoTabs
          label="Trace preset"
          value={preset}
          options={PRESET_OPTIONS}
          disabled={!canEdit}
          onChange={(key) => loadPreset(props, key)}
        />
        {canEdit ? (
          <AlgoButton
            icon={PencilIcon}
            label={edit ? 'Done editing steps' : 'Edit steps'}
            pressed={edit}
            onClick={toggleEdit}
          />
        ) : null}
      </div>

      {rows.length === 0 ? (
        <AlgoEmpty
          action={
            canEdit ? (
              <AlgoButton icon={PlusIcon} onClick={addRow}>
                Add step
              </AlgoButton>
            ) : null
          }
        >
          No steps yet.
        </AlgoEmpty>
      ) : (
        <div className="idea-algo__scroll">
          <table className="idea-algo__table" aria-label="Execution trace">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Line</th>
                <th scope="col">Variables</th>
                <th scope="col">Condition</th>
                <th scope="col">Action</th>
                {edit ? (
                  <th scope="col">
                    <span className="idea-algo__sr">Delete</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((item, index) => {
                const step = index + 1;
                const current = index === activeStep;
                return (
                  <tr key={item.id} data-current={current || undefined}>
                    <td>
                      <button
                        tabIndex={0}
                        type="button"
                        className="idea-trace__step"
                        aria-label={`Go to step ${step}`}
                        aria-current={current ? 'step' : undefined}
                        onClick={() => setStep(index)}
                      >
                        {step}
                      </button>
                    </td>
                    <td className="idea-algo__mono">
                      {edit ? (
                        <AlgoInput
                          label={`Step ${step} line`}
                          value={String(item.line)}
                          mono
                          maxLength={5}
                          className="idea-trace__line"
                          onCommit={(value) => {
                            const line = Number.parseInt(value, 10);
                            if (!Number.isFinite(line) || line <= 0) {
                              props.env.notify('A line number is a whole number from 1');
                              return false;
                            }
                            updateRow(item.id, { line });
                            return true;
                          }}
                        />
                      ) : (
                        `L${item.line}`
                      )}
                    </td>
                    <td className="idea-algo__mono">{field(item, 'vars', 'variables', step)}</td>
                    <td className="idea-algo__mono">
                      {field(item, 'condition', 'condition', step)}
                    </td>
                    <td>
                      {edit ? (
                        field(item, 'result', 'action', step)
                      ) : (
                        <span
                          className="idea-algo__chip"
                          data-tone={RESULT_HIT.test(item.result) ? 'good' : undefined}
                        >
                          {item.result || '—'}
                        </span>
                      )}
                    </td>
                    {edit ? (
                      <td>
                        <AlgoButton
                          icon={Trash2Icon}
                          label={`Delete step ${step}`}
                          tone="bad"
                          onClick={() => deleteRow(item.id)}
                        />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="idea-algo__bar idea-algo__bar--foot">
        <AlgoButton
          icon={PlayIcon}
          tone="accent"
          disabled={rows.length === 0}
          onClick={() => setStep((activeStep + 1) % Math.max(1, rows.length))}
        >
          Step {rows.length ? activeStep + 1 : 0}/{rows.length}
        </AlgoButton>
        <AlgoButton
          icon={RotateCcwIcon}
          label="Back to the first step"
          disabled={rows.length === 0 || activeStep === 0}
          onClick={() => setStep(0)}
        />
        {canEdit && rows.length ? (
          <AlgoButton icon={PlusIcon} onClick={addRow}>
            Add step
          </AlgoButton>
        ) : null}
      </div>
    </div>
  );
});

function IdeaTraceTableSettings(props: IdeaNodeBodyProps) {
  const preset = readPreset(props.note);
  const disabled = !props.board.canEdit;
  return (
    <>
      <SettingsRow label="Trace" hint="Loading a preset replaces the rows (undo restores them)">
        <SettingsSelect
          label="Trace preset"
          value={presetFor(preset) ? preset : 'custom'}
          disabled={disabled}
          options={[
            ...Object.entries(PRESET_TRACES).map(([value, item]) => ({
              value,
              label: item.title,
            })),
            { value: 'custom', label: 'Custom' },
          ]}
          onChange={(key) => loadPreset(props, key)}
        />
      </SettingsRow>
      <SettingsRow label="Steps" hint="Double-click the card to edit or delete rows">
        <span className="idea-settings__value">{readTraceRows(props.note).length}</span>
      </SettingsRow>
    </>
  );
}

/** The body's own buttons, so the toolbar, ⋯ and right-click menus reach them too. */
function traceTableActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, editing, setEditing } = props;
  const canEdit = board.canEdit;
  const edit = editing && canEdit;
  return [
    {
      id: 'edit-steps',
      label: edit ? 'Done editing steps' : 'Edit steps',
      icon: PencilIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      active: edit,
      disabled: !canEdit,
      run: () => setEditing(!edit),
    },
    {
      id: 'add-step',
      label: 'Add step',
      icon: PlusIcon,
      group: 'edit',
      primary: true,
      disabled: !canEdit,
      run: () => addTraceRow(props),
    },
    {
      id: 'copy-markdown',
      label: 'Copy as Markdown table',
      icon: ClipboardCopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(traceMarkdown(note)).then((ok) =>
          env.notify(ok ? 'Trace copied as a Markdown table' : 'Could not reach the clipboard'),
        );
      },
    },
  ];
}

export const TRACE_TABLE_NODE: IdeaNodeKindModule = {
  kind: 'trace-table',
  label: 'Trace table',
  icon: TableIcon,
  size: { width: 460, height: 280 },
  minSize: { width: 340, height: 200 },
  Body: IdeaTraceTableCardBody,
  Settings: IdeaTraceTableSettings,
  actions: traceTableActions,
  edit: 'inline',
  summary: (note) => {
    const rows = readTraceRows(note);
    return `Trace table, ${countLabel(rows.length, 'step')}${
      rows.length
        ? `: ${rows
            .map((item) => item.result)
            .filter(Boolean)
            .join('; ')}`
        : ''
    }`;
  },
};

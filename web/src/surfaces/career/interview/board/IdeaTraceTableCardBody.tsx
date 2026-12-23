/**
 * Trace table card — a step-by-step variable inspector for algorithm
 * pair-programming, interviews and whiteboarding.
 *
 * Rows are content (one undo step per edit, edited inline after double-click);
 * the highlighted step is walkthrough state the room shares outside undo.
 */
import { memo, useEffect, useRef } from 'react';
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
} from './ideaAlgorithmKit';
import { ideaRowFlagKey, isIdeaRowKey } from './ideaBoardDocument';
import { blurLeavesCard, focusCard, useSharedNoteMeta } from './ideaCardBodyKit';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect } from './IdeaSettingsControls';
import {
  clearedTraceSteps,
  PRESET_TRACES,
  readTracePreset,
  readTraceRows,
  TRACE_MAX_ROWS,
  TRACE_PRESET_OPTIONS,
  traceMarkdown,
  tracePresetFor,
  traceRowEdit,
  traceRowJson,
  type TraceRow,
} from './ideaTraceTableModel';

export { traceMarkdown };

type TraceField = 'vars' | 'condition' | 'result';

const MAX_ROWS = TRACE_MAX_ROWS;
const PRESET_OPTIONS = TRACE_PRESET_OPTIONS;
const presetFor = tracePresetFor;
const readPreset = readTracePreset;
const rowEdit = traceRowEdit;
const rowJson = traceRowJson;
const clearedSteps = clearedTraceSteps;

/** What one step's own key may hold (the board caps row keys at 2000 characters). */
const ROW_TEXT_LIMIT = 2000;

const isIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function writeRows(props: IdeaNodeBodyProps, rows: TraceRow[], extra = {}) {
  const list = rows.map(({ stored: _stored, ...row }) => row);
  return commitJsonMeta(props, 'traceRows', list, { tracePreset: 'custom', ...extra });
}

/** Cards whose new blank step should take the keyboard once its row renders. */
const FOCUS_NEW_STEP_TOKEN = createRuntimeToken<Set<string>>('career/trace-focus-new-step');
const focusNewStepSet = (runtime: AppRuntime | undefined) =>
  runtime?.get(FOCUS_NEW_STEP_TOKEN, () => new Set());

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
    focusNewStepSet(props.env.runtime)?.add(props.note.id);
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

  const runtime = useAppRuntime();
  // A step just added (from the card or its menus) opens with its first field focused.
  useEffect(() => {
    const pending = focusNewStepSet(runtime);
    if (!edit || !pending?.has(note.id)) return;
    pending.delete(note.id);
    rootRef.current
      ?.querySelector<HTMLInputElement>('tbody tr:last-child input[aria-label$="variables"]')
      ?.focus({ preventScroll: true });
  }, [edit, note.id, rows.length, runtime]);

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

/**
 * Test matrix card — an edge-case checklist for tech interviews (arrays,
 * strings, trees, graphs, DP boundaries).
 *
 * Cases are content: ticking, adding, editing (double-click the card) and
 * deleting are one undo step each. The list lives as JSON in one meta key, so
 * a write that would pass the document's value limit is refused with a notice.
 */
import { memo, useEffect, useRef, useState } from 'react';
import {
  CheckIcon,
  CheckCircle2Icon,
  CircleIcon,
  CopyIcon,
  PencilIcon,
  PlusIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import {
  AlgoButton,
  AlgoEmpty,
  AlgoFar,
  AlgoInput,
  AlgoSelect,
  commitJsonMeta,
  commitMeta,
  readJsonListSafe,
  rowsMissingFromList,
  useCopied,
} from './ideaAlgorithmKit';
import {
  ideaRowFlagKey,
  ideaRowValue,
  isIdeaRowKey,
  type IdeaNote,
  type IdeaNoteMetaPatch,
} from './ideaBoardDocument';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow } from './IdeaSettingsControls';

type TestCategory = 'array' | 'string' | 'tree' | 'graph' | 'custom';

interface TestCaseItem {
  id: string;
  category: TestCategory;
  input: string;
  expected: string;
  reason: string;
  checked: boolean;
  /** The id is the case's own (stored, unique), not a stand-in for an old id-less case. */
  stored?: boolean;
}

const PRESET_TEST_CASES: TestCaseItem[] = [
  {
    id: 'tc-empty',
    category: 'array',
    input: '[]',
    expected: '0 / null / []',
    reason: 'Zero-element boundary (empty collection)',
    checked: true,
  },
  {
    id: 'tc-single',
    category: 'array',
    input: '[42]',
    expected: 'Base case return',
    reason: 'Single element (cannot pair or step)',
    checked: true,
  },
  {
    id: 'tc-duplicates',
    category: 'array',
    input: '[2, 2, 2, 2]',
    expected: 'Proper count / no infinite loop',
    reason: 'Identical repeated elements',
    checked: false,
  },
  {
    id: 'tc-negatives',
    category: 'array',
    input: '[-10, -5, 0, 3, 8]',
    expected: 'Signed arithmetic / absolute bounds',
    reason: 'Negative values and zero crossing',
    checked: false,
  },
  {
    id: 'tc-overflow',
    category: 'array',
    input: '[2^31 - 1, 1]',
    expected: 'Safe 64-bit or BigInt handling',
    reason: 'Integer 32-bit overflow boundary',
    checked: false,
  },
  {
    id: 'tc-str-special',
    category: 'string',
    input: '"   A man, a plan... "',
    expected: 'Sanitized alpha-numeric',
    reason: 'Whitespace, punctuation, casing',
    checked: false,
  },
  {
    id: 'tc-tree-skewed',
    category: 'tree',
    input: '1 -> 2 -> 3 -> 4 (degenerate)',
    expected: 'Stack overflow safe',
    reason: 'Skewed tree degenerate O(N) recursion depth',
    checked: false,
  },
  {
    id: 'tc-graph-disconnect',
    category: 'graph',
    input: 'Nodes [0,1,2,3], Edges [[0,1]]',
    expected: 'Check all connected components',
    reason: 'Disconnected components & isolated vertices',
    checked: false,
  },
];

const CATEGORIES: readonly { value: TestCategory; label: string }[] = [
  { value: 'array', label: 'Array' },
  { value: 'string', label: 'String' },
  { value: 'tree', label: 'Tree' },
  { value: 'graph', label: 'Graph' },
  { value: 'custom', label: 'Custom' },
];

const MAX_CASES = 60;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function readTestCases(note: IdeaNote): TestCaseItem[] {
  const listed = readJsonListSafe<Record<string, unknown>>(
    note.meta.testCases,
    PRESET_TEST_CASES as unknown as Record<string, unknown>[],
    (item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null,
  );
  // A case added while someone else's add rewrote the list lives on in its row key.
  const known = new Set(listed.map((item) => (typeof item.id === 'string' ? item.id : '')));
  const raw = [
    ...listed,
    ...rowsMissingFromList<Record<string, unknown>>(note.meta, known, (value, id) =>
      typeof value.input === 'string' ? { ...value, id } : null,
    ),
  ];
  const taken = new Set<string>();
  return raw.slice(0, MAX_CASES).map((item, index) => {
    const own = typeof item.id === 'string' && item.id ? item.id : '';
    const base = own || `tc-${index}`;
    let id = base;
    for (let copy = 2; taken.has(id); copy++) id = `${base}-${copy}`;
    taken.add(id);
    // Only a case's own id names its tick key: a stand-in shifts when a case goes.
    const stored = !!own && id === own;
    const row = rowData(note, stored ? id : null, item);
    return {
      id,
      category:
        row.category ??
        (CATEGORIES.some((option) => option.value === item.category)
          ? (item.category as TestCategory)
          : 'custom'),
      input: row.input ?? text(item.input),
      expected: row.expected ?? text(item.expected),
      reason: row.reason ?? text(item.reason),
      checked: row.checked ?? item.checked === true,
      stored,
    };
  });
}

/** A case's row data or tick from its own `row-<id>` key. */
function rowData(
  note: IdeaNote,
  id: string | null,
  item: Record<string, unknown>,
): Partial<TestCaseItem> {
  const key = id ? ideaRowFlagKey(id) : null;
  const flag = key ? note.meta[key] : undefined;
  if (typeof flag === 'boolean') {
    return { checked: flag };
  }
  if (typeof flag === 'string') {
    try {
      const parsed = JSON.parse(flag);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          ...(typeof parsed.checked === 'boolean' ? { checked: parsed.checked } : {}),
          ...(typeof parsed.input === 'string' ? { input: parsed.input } : {}),
          ...(typeof parsed.expected === 'string' ? { expected: parsed.expected } : {}),
          ...(typeof parsed.reason === 'string' ? { reason: parsed.reason } : {}),
          ...(typeof parsed.category === 'string' &&
          CATEGORIES.some((c) => c.value === parsed.category)
            ? { category: parsed.category as TestCategory }
            : {}),
        };
      }
    } catch {
      // Malformed stored state reads as unchecked.
    }
  }
  return { checked: item.checked === true };
}

/** Clears the tick keys of `tests` (they go with their cases). */
function clearedTicks(tests: readonly TestCaseItem[]): IdeaNoteMetaPatch {
  const patch: IdeaNoteMetaPatch = {};
  for (const test of tests) {
    const key = test.stored ? ideaRowFlagKey(test.id) : null;
    if (key) patch[key] = null;
  }
  return patch;
}

/** Clears every row key on the card (a fresh pass, new cases): leftovers would tick them again. */
function clearedAllTicks(note: IdeaNote): IdeaNoteMetaPatch {
  const patch: IdeaNoteMetaPatch = {};
  for (const key of Object.keys(note.meta)) if (isIdeaRowKey(key)) patch[key] = null;
  return patch;
}

/** The list as stored: without the reader's bookkeeping. */
const storedCases = (tests: readonly TestCaseItem[]) =>
  tests.map(({ stored: _stored, ...test }) => test);

/** A case's whole value, as its row key holds it. */
const rowJson = (test: Omit<TestCaseItem, 'id' | 'stored'>) =>
  JSON.stringify({
    checked: test.checked,
    input: test.input,
    expected: test.expected,
    reason: test.reason,
    category: test.category,
  });

function coverage(tests: readonly TestCaseItem[]) {
  const passed = tests.filter((test) => test.checked).length;
  return {
    total: tests.length,
    passed,
    percent: tests.length ? Math.round((passed / tests.length) * 100) : 0,
  };
}

function testSuiteText(tests: readonly TestCaseItem[]): string {
  return tests
    .map(
      (test, index) =>
        `// Test ${index + 1}: ${test.reason}\nexpect(solve(${test.input})).toEqual(${test.expected});`,
    )
    .join('\n\n');
}

interface Draft {
  reason: string;
  input: string;
  expected: string;
  category: TestCategory;
}

const EMPTY_DRAFT: Draft = { reason: '', input: '', expected: '', category: 'custom' };

/** Each mounted card's "new case" form opener, so the menu's Add edge case opens the same form. */
const draftOpeners = new Map<string, () => void>();

const IdeaTestMatrixCardBody = memo(function IdeaTestMatrixCardBody(props: IdeaNodeBodyProps) {
  const { note, board, env, editing, setEditing, far } = props;
  const tests = readTestCases(note);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [copied, copy] = useCopied();
  const rootRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const stats = coverage(tests);
  const canEdit = board.canEdit;
  const edit = editing && canEdit;
  const drafting = draft !== null;

  useEffect(() => {
    const id = note.id;
    const open = () => setDraft((current) => current ?? EMPTY_DRAFT);
    draftOpeners.set(id, open);
    return () => {
      if (draftOpeners.get(id) === open) draftOpeners.delete(id);
    };
  }, [note.id]);
  useEffect(() => {
    if (drafting) reasonRef.current?.focus({ preventScroll: true });
  }, [drafting]);

  if (far) {
    return (
      <AlgoFar
        icon={ShieldCheckIcon}
        title={`${stats.percent}% covered`}
        detail={`${stats.passed} of ${stats.total} cases`}
      />
    );
  }

  const write = (next: TestCaseItem[], extra: IdeaNoteMetaPatch = {}) =>
    commitJsonMeta(props, 'testCases', storedCases(next), extra);
  /** False when the edit was refused (after saying why). */
  const update = (id: string, patch: Partial<TestCaseItem>): boolean => {
    const current = tests.find((test) => test.id === id);
    if (!current) return false;
    const updated = tests.map((test) => (test.id === id ? { ...test, ...patch } : test));
    const key = current.stored ? ideaRowFlagKey(id) : null;
    if (key) {
      const json = rowJson({ ...current, ...patch });
      // The document skips a row value past its cap, and the row key's stale copy would win.
      if (ideaRowValue(json) === undefined) {
        env.notify('This case is too long — shorten its input or expected value');
        return false;
      }
      return write(updated, { [key]: json });
    }
    return write(updated);
  };
  // A tick goes to the row's own key, so two people ticking different rows both land.
  const tick = (test: TestCaseItem) => {
    const key = test.stored ? ideaRowFlagKey(test.id) : null;
    if (key) {
      const existing = note.meta[key];
      if (typeof existing === 'string') {
        try {
          const parsed = JSON.parse(existing);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            commitMeta(board, note.id, {
              [key]: JSON.stringify({ ...parsed, checked: !test.checked }),
            });
            return;
          }
        } catch {
          // Malformed stored state falls through to a plain toggle.
        }
      }
      commitMeta(board, note.id, { [key]: !test.checked });
    } else {
      update(test.id, { checked: !test.checked });
    }
  };

  const add = () => {
    if (!draft || !draft.input.trim()) return;
    if (tests.length >= MAX_CASES) {
      env.notify(`A matrix holds up to ${MAX_CASES} cases`);
      return;
    }
    const item: TestCaseItem = {
      id: `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      category: draft.category,
      input: draft.input.trim(),
      expected: draft.expected.trim() || 'Expected value',
      reason: draft.reason.trim() || 'Custom case',
      checked: false,
    };
    // The case also goes to its own row key, so a racing add's list cannot drop it.
    const key = ideaRowFlagKey(item.id);
    const json = rowJson(item);
    const own = key && ideaRowValue(json) !== undefined ? { [key]: json } : {};
    if (write([...tests, item], own)) setDraft(null);
  };

  const toggleEdit = () => {
    setEditing(!edit);
    if (edit) focusCard(rootRef.current);
  };

  return (
    <div
      ref={rootRef}
      className="idea-algo idea-tests"
      data-editing={edit || undefined}
      // Esc in any case field saves it and leaves edit mode; so does focus leaving the card.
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
        <span className="idea-algo__label">
          Coverage <b className="idea-algo__mono">{stats.percent}%</b> ({stats.passed}/{stats.total}
          )
        </span>
        <span className="idea-algo__row">
          <AlgoButton
            icon={copied ? CheckIcon : CopyIcon}
            disabled={!tests.length}
            onClick={() => copy(testSuiteText(tests))}
          >
            {copied ? 'Copied' : 'Copy suite'}
          </AlgoButton>
          {canEdit ? (
            <AlgoButton
              icon={PencilIcon}
              label={edit ? 'Done editing cases' : 'Edit cases'}
              pressed={edit}
              onClick={toggleEdit}
            />
          ) : null}
        </span>
      </div>
      <div
        className="idea-algo__progress"
        role="progressbar"
        aria-label="Coverage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={stats.percent}
      >
        <span style={{ width: `${stats.percent}%` }} />
      </div>

      {tests.length === 0 ? (
        <AlgoEmpty
          action={
            canEdit && !draft ? (
              <AlgoButton icon={PlusIcon} onClick={() => setDraft(EMPTY_DRAFT)}>
                Add edge case
              </AlgoButton>
            ) : null
          }
        >
          No test cases yet.
        </AlgoEmpty>
      ) : (
        <ul className="idea-algo__list idea-algo__scroll" aria-label="Test cases">
          {tests.map((test, index) =>
            edit ? (
              <li key={test.id} className="idea-tests__case idea-tests__case--edit">
                <AlgoInput
                  label={`Case ${index + 1} reason`}
                  value={test.reason}
                  placeholder="Reason"
                  onCommit={(reason) => update(test.id, { reason })}
                />
                <AlgoSelect
                  label={`Case ${index + 1} category`}
                  value={test.category}
                  options={CATEGORIES}
                  onChange={(category) => update(test.id, { category })}
                />
                <AlgoButton
                  icon={Trash2Icon}
                  tone="bad"
                  label={`Delete case ${index + 1}`}
                  onClick={() =>
                    commitJsonMeta(
                      props,
                      'testCases',
                      storedCases(tests.filter((item) => item.id !== test.id)),
                      clearedTicks([test]),
                    )
                  }
                />
                <AlgoInput
                  label={`Case ${index + 1} input`}
                  value={test.input}
                  mono
                  placeholder="Input"
                  onCommit={(input) => update(test.id, { input })}
                />
                <AlgoInput
                  label={`Case ${index + 1} expected`}
                  value={test.expected}
                  mono
                  placeholder="Expected"
                  onCommit={(expected) => update(test.id, { expected })}
                />
              </li>
            ) : (
              <li
                key={test.id}
                className="idea-tests__case"
                data-checked={test.checked || undefined}
              >
                <button
                  tabIndex={!canEdit ? -1 : 0}
                  type="button"
                  role="checkbox"
                  aria-checked={test.checked}
                  aria-label={test.reason || `Case ${index + 1}`}
                  className="idea-tests__check"
                  disabled={!canEdit}
                  onClick={() => tick(test)}
                >
                  {test.checked ? (
                    <CheckCircle2Icon size={14} aria-hidden />
                  ) : (
                    <CircleIcon size={14} aria-hidden />
                  )}
                </button>
                <div className="idea-tests__text">
                  <span className="idea-tests__reason">{test.reason || '—'}</span>
                  <span className="idea-algo__mono idea-algo__muted">
                    {test.input} → {test.expected}
                  </span>
                </div>
                <span className="idea-algo__chip">{test.category}</span>
              </li>
            ),
          )}
        </ul>
      )}

      {canEdit ? (
        draft ? (
          <form
            className="idea-algo__panel idea-tests__form"
            aria-label="New test case"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
            onKeyDown={(event) => {
              // Escape saves like everywhere on the board: a case with an input is
              // added, an empty form just closes; the keyboard goes back to the card.
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (draft.input.trim()) add();
              else setDraft(null);
              focusCard(event.currentTarget);
            }}
          >
            <input
              ref={reasonRef}
              className="idea-algo__input"
              aria-label="Reason"
              placeholder="Boundary or failure scenario"
              value={draft.reason}
              maxLength={160}
              onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
            />
            <div className="idea-algo__row">
              <input
                className="idea-algo__input idea-algo__mono"
                aria-label="Input"
                placeholder="Input, e.g. [0, 0, 0]"
                value={draft.input}
                maxLength={240}
                onChange={(event) => setDraft({ ...draft, input: event.target.value })}
              />
              <input
                className="idea-algo__input idea-algo__mono"
                aria-label="Expected"
                placeholder="Expected"
                value={draft.expected}
                maxLength={240}
                onChange={(event) => setDraft({ ...draft, expected: event.target.value })}
              />
              <AlgoSelect
                label="Category"
                value={draft.category}
                options={CATEGORIES}
                onChange={(category) => setDraft({ ...draft, category })}
              />
            </div>
            <div className="idea-algo__row idea-algo__row--end">
              <AlgoButton
                onClick={() => {
                  setDraft(null);
                  focusCard(rootRef.current);
                }}
              >
                Cancel
              </AlgoButton>
              <AlgoButton
                tone="accent"
                disabled={!draft.input.trim()}
                onClick={() => {
                  add();
                  focusCard(rootRef.current);
                }}
              >
                Add case
              </AlgoButton>
            </div>
          </form>
        ) : tests.length ? (
          <AlgoButton icon={PlusIcon} onClick={() => setDraft(EMPTY_DRAFT)}>
            Add edge case
          </AlgoButton>
        ) : null
      ) : null}
    </div>
  );
});

function IdeaTestMatrixSettings(props: IdeaNodeBodyProps) {
  const tests = readTestCases(props.note);
  const stats = coverage(tests);
  const disabled = !props.board.canEdit;
  return (
    <>
      <SettingsRow label="Coverage" hint="Double-click the card to edit or delete cases">
        <span className="idea-settings__value">
          {stats.passed}/{stats.total} ({stats.percent}%)
        </span>
      </SettingsRow>
      <SettingsRow label="Untick all" hint="Start a fresh pass over the same cases">
        <button
          tabIndex={0}
          type="button"
          className="idea-settings__btn"
          disabled={disabled || stats.passed === 0}
          onClick={() =>
            commitJsonMeta(
              props,
              'testCases',
              storedCases(tests.map((test) => ({ ...test, checked: false }))),
              clearedAllTicks(props.note),
            )
          }
        >
          Untick
        </button>
      </SettingsRow>
      <SettingsRow label="Starter checklist" hint="Replace the cases with the edge-case presets">
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          className="idea-settings__btn"
          disabled={disabled}
          onClick={() =>
            commitJsonMeta(props, 'testCases', PRESET_TEST_CASES, clearedAllTicks(props.note))
          }
        >
          Restore
        </button>
      </SettingsRow>
    </>
  );
}

/** The body's own buttons, so the toolbar, ⋯ and right-click menus reach them too. */
function testMatrixActions({ note, board, env, editing, setEditing, far }: IdeaNodeBodyProps) {
  const tests = readTestCases(note);
  const canEdit = board.canEdit;
  const edit = editing && canEdit;
  const actions: IdeaNodeAction[] = [
    {
      id: 'edit-cases',
      label: edit ? 'Done editing cases' : 'Edit cases',
      icon: PencilIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      active: edit,
      disabled: !canEdit,
      run: () => setEditing(!edit),
    },
    {
      id: 'add-case',
      label: 'Add edge case',
      icon: PlusIcon,
      group: 'edit',
      primary: true,
      // The new case's form lives in the full body, not the zoomed-out summary.
      disabled: !canEdit || far,
      run: () => draftOpeners.get(note.id)?.(),
    },
    {
      id: 'copy-suite',
      label: 'Copy test suite',
      icon: CopyIcon,
      group: 'share',
      primary: true,
      disabled: !tests.length,
      run: () =>
        void copyTextToClipboard(testSuiteText(tests)).then((ok) =>
          env.notify(ok ? 'Test suite copied' : 'Could not reach the clipboard'),
        ),
    },
  ];
  return actions;
}

export const TEST_MATRIX_NODE: IdeaNodeKindModule = {
  kind: 'test-matrix',
  label: 'Test matrix',
  icon: ShieldCheckIcon,
  size: { width: 440, height: 350 },
  minSize: { width: 340, height: 260 },
  Body: IdeaTestMatrixCardBody,
  Settings: IdeaTestMatrixSettings,
  actions: testMatrixActions,
  edit: 'inline',
  summary: (note) => {
    const tests = readTestCases(note);
    const stats = coverage(tests);
    return `Test matrix ${stats.passed}/${stats.total}: ${tests.map((test) => test.reason).join('; ')}`;
  },
};

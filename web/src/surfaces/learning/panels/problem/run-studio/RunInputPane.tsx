import { useId } from 'react';
import { CheckIcon, ChevronDownIcon, EyeIcon, Trash2Icon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { CaseLabPopover } from './CaseLabPopover';
import { RUN_CASE_KIND_LABEL, type RunCaseKind } from './RunCaseConsole';
import { displayOutput, type RunTestCase } from './runStudioShared';
import type { RunSavedCase, RunSavedCasesApi } from './useRunSavedCases';

const INPUT_PLACEHOLDER = '{\n  "nums": [2, 7, 11, 15],\n  "target": 9\n}';

function SavedCaseFields({
  saved,
  matches,
  onUpdate,
}: {
  saved: RunSavedCase;
  matches: boolean | null;
  onUpdate: RunSavedCasesApi['update'];
}) {
  const expectedId = useId();
  return (
    <div className="tal-run__case-expect" data-match={matches === null ? undefined : matches}>
      <label htmlFor={expectedId}>Expected output</label>
      <textarea
        id={expectedId}
        rows={1}
        value={saved.expected}
        spellCheck={false}
        placeholder="Optional, for example [0, 1]"
        onChange={(event) => onUpdate(saved.id, { expected: event.target.value })}
      />
      {matches === null ? null : (
        <p role="status">
          {matches ? <CheckIcon aria-hidden /> : <XIcon aria-hidden />}
          {matches ? 'Output matches what you expected' : 'Output differs from what you expected'}
        </p>
      )}
    </div>
  );
}

/** The JSON the next run will use, with what the selected case is and where it came from. */
export function RunInputPane({
  panelId,
  problemId,
  kind,
  selectedCase,
  saved,
  savedMatches,
  inputText,
  onInputChange,
  onUpdateSaved,
  onRemoveSaved,
  open,
  setOpen,
  labInput,
  onLabPick,
}: {
  panelId: string;
  problemId: string;
  kind: RunCaseKind;
  selectedCase: RunTestCase | null;
  /** The learner's own kept case, when one is selected. */
  saved: RunSavedCase | null;
  savedMatches: boolean | null;
  inputText: string;
  onInputChange: (value: string) => void;
  onUpdateSaved?: RunSavedCasesApi['update'] | undefined;
  onRemoveSaved?: RunSavedCasesApi['remove'] | undefined;
  open: boolean;
  setOpen: (update: (open: boolean) => boolean) => void;
  labInput: unknown;
  onLabPick: (value: unknown) => void;
}) {
  const outcome =
    selectedCase?.expected !== undefined
      ? { label: 'Expected output', value: selectedCase.expected }
      : selectedCase?.workedOutcome !== undefined
        ? { label: 'Worked-example outcome', value: selectedCase.workedOutcome }
        : null;

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-label={
        selectedCase
          ? `${selectedCase.label} input`
          : saved
            ? `${saved.name || 'Untitled case'} input`
            : 'Your input'
      }
      className="tal-run__input"
      data-kind={kind}
    >
      <div className="tal-run__pane-head">
        <button
          tabIndex={0}
          type="button"
          className="tal-run__pane-head-toggle"
          aria-label={open ? 'Collapse the input pane' : 'Expand the input pane'}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronDownIcon className={cn(!open && '-rotate-90')} aria-hidden />
          Input
        </button>
        {saved && onUpdateSaved && onRemoveSaved ? (
          <>
            <input
              type="text"
              className="tal-run__case-rename"
              aria-label="Testcase name"
              value={saved.name}
              placeholder="Untitled case"
              maxLength={40}
              onChange={(event) => onUpdateSaved(saved.id, { name: event.target.value })}
            />
            <Tooltip label="Delete this testcase" side="bottom">
              <button
                tabIndex={0}
                type="button"
                className="tal-run__icon-btn"
                aria-label={`Delete ${saved.name || 'this testcase'}`}
                onClick={() => onRemoveSaved(saved.id)}
              >
                <Trash2Icon aria-hidden />
              </button>
            </Tooltip>
          </>
        ) : (
          <>
            <em className="tal-run__case-kind" data-kind={kind}>
              {RUN_CASE_KIND_LABEL[kind]}
            </em>
            <span className="tal-run__pane-head-detail">
              {selectedCase ? selectedCase.detail : 'Not an official case — never graded'}
            </span>
          </>
        )}
        <div className="tal-run__pane-head-trail">
          <CaseLabPopover key={problemId} input={labInput} onPick={onLabPick} />
          {outcome ? (
            <div className="tal-run__expected-peek">
              <button
                tabIndex={0}
                type="button"
                className="tal-run__expected-peek-btn"
                aria-label={`Expected — show ${outcome.label.toLowerCase()}`}
              >
                <EyeIcon aria-hidden />
                Expected
              </button>
              <div className="tal-run__expected-peek-panel" role="tooltip">
                <span className="tal-run__result-label">{outcome.label}</span>
                <pre className="tal-run__result-value">{displayOutput(outcome.value)}</pre>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {open ? (
        <>
          <textarea
            value={inputText}
            onChange={(event) => onInputChange(event.target.value)}
            readOnly={selectedCase !== null}
            spellCheck={false}
            placeholder={INPUT_PLACEHOLDER}
            className="tal-run__input-json ws-scroll"
            aria-label={selectedCase ? 'Selected testcase input' : 'Custom testcase input'}
          />
          {saved && onUpdateSaved ? (
            <SavedCaseFields saved={saved} matches={savedMatches} onUpdate={onUpdateSaved} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

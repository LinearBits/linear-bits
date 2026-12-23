import { XIcon } from 'lucide-react';
import type { IdeaNoteMetaPatch } from './ideaBoardDocument';
import {
  SettingsArea,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
  SettingsText,
} from './IdeaSettingsControls';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import {
  CODE_LANGUAGES,
  EXPECTED_LIMIT,
  STDIN_LIMIT,
  TEXT_SIZES,
  codeLanguageOf,
  lineNumbersOn,
  metaString,
  metaText,
  parseLastRun,
  tabSizeOf,
  textSizeOf,
  type CodeLanguageId,
  type StoredRun,
  type TextSizeId,
} from './ideaCodeCardHelpers';
import { lockedFor } from './ideaCodeShared';

// Settings
// ---------------------------------------------------------------------------

const LANGUAGE_OPTIONS = CODE_LANGUAGES.map((lang) => ({ value: lang.id, label: lang.label }));
const TEXT_SIZE_OPTIONS = TEXT_SIZES.map((size) => ({ value: size.id, label: size.short }));
const TAB_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: '2', label: '2' },
  { value: '4', label: '4' },
] as const;

function runSummary(run: StoredRun | null): string {
  if (!run) return 'No run yet';
  return `${run.ok ? 'Exit 0' : `Exit ${run.exitCode ?? 'error'}`} · ${run.timeMs}ms`;
}

/** Every per-card option of a code card (the toolbar's cycles and the console's inputs). */
export function CodeSettings({ note, board, env }: IdeaNodeBodyProps) {
  const lockedForMe = lockedFor(note, env);
  const disabled = !board.canEdit || lockedForMe;
  const write = (patch: IdeaNoteMetaPatch) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  const tab = tabSizeOf(note);
  const lastRun = parseLastRun(note.meta.lastRun);
  const complexity = (key: 'time' | 'space', label: string, placeholder: string) => (
    <SettingsRow label={label}>
      <SettingsText
        label={label}
        value={metaText(note, key)}
        disabled={disabled}
        maxLength={24}
        placeholder={placeholder}
        onCommit={(value) => write({ [key]: value.trim() ? value.trim() : null })}
      />
    </SettingsRow>
  );
  return (
    <>
      {lockedForMe ? (
        <p className="idea-settings__lead">The host made this code read-only.</p>
      ) : null}
      {note.meta.reference !== true ? (
        <SettingsRow label="Language">
          <SettingsSelect
            label="Code language"
            value={codeLanguageOf(note) as CodeLanguageId}
            options={LANGUAGE_OPTIONS}
            disabled={disabled}
            onChange={(language) => {
              board.checkpoint();
              board.updateNote(note.id, { language });
            }}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Text size" hint="Everyone sees it (screen-shared interviews)">
        <SettingsSegmented<TextSizeId>
          label="Text size"
          value={textSizeOf(note).id}
          options={TEXT_SIZE_OPTIONS}
          disabled={disabled}
          onChange={(font) => write({ font: font === 'sm' ? null : font })}
        />
      </SettingsRow>
      <SettingsRow label="Tab size" hint="Spaces per indent; Auto follows the code">
        <SettingsSegmented
          label="Tab size"
          value={tab ? (String(tab) as '2' | '4') : 'auto'}
          options={TAB_OPTIONS}
          disabled={disabled}
          onChange={(value) => write({ tab: value === 'auto' ? null : Number(value) })}
        />
      </SettingsRow>
      <SettingsRow label="Line numbers">
        <SettingsSwitch
          label="Line numbers"
          checked={lineNumbersOn(note)}
          disabled={disabled}
          onChange={(on) => write({ numbers: on ? null : false })}
        />
      </SettingsRow>
      <SettingsRow label="Word wrap">
        <SettingsSwitch
          label="Word wrap"
          checked={note.meta.wrap === true}
          disabled={disabled}
          onChange={(on) => write({ wrap: on ? true : null })}
        />
      </SettingsRow>
      {complexity('time', 'Time complexity', 'O(n)')}
      {complexity('space', 'Space complexity', 'O(1)')}
      <SettingsRow
        label="Read-only for guests"
        hint={env.role?.() === 'guest' ? 'Set by the host' : 'Guests can read but not edit'}
      >
        <SettingsSwitch
          label="Read-only for guests"
          checked={note.meta.locked === true}
          disabled={!board.canEdit || env.role?.() === 'guest'}
          onChange={(on) => write({ locked: on ? true : null })}
        />
      </SettingsRow>
      <SettingsRow label="Stdin" hint="Fed to every run">
        <SettingsArea
          label="Standard input"
          value={metaString(note, 'stdin')}
          disabled={disabled}
          maxLength={STDIN_LIMIT}
          placeholder="None"
          mono
          onCommit={(stdin) => write({ stdin: stdin || null })}
        />
      </SettingsRow>
      <SettingsRow label="Expected output" hint="Each run is checked against it">
        <SettingsArea
          label="Expected output"
          value={metaString(note, 'expectedOutput')}
          disabled={disabled}
          maxLength={EXPECTED_LIMIT}
          placeholder="None"
          mono
          onCommit={(expectedOutput) => write({ expectedOutput: expectedOutput || null })}
        />
      </SettingsRow>
      <SettingsRow label="Last run" hint={runSummary(lastRun)}>
        <button
          tabIndex={!board.canEdit || !lastRun ? -1 : 0}
          type="button"
          className="idea-settings__btn"
          disabled={!board.canEdit || !lastRun}
          onClick={() => write({ lastRun: null })}
        >
          <XIcon size={12} aria-hidden />
          Clear output
        </button>
      </SettingsRow>
    </>
  );
}

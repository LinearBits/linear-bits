/**
 * Pieces the eight "algorithms & DSA" card bodies share (Big-O, trace table,
 * DS visualizer, recursion tree, pattern, test matrix, scene link, dojo
 * drill): guarded meta reads and writes, the zoomed-out summary, the empty
 * state, and the small controls, so every one of them looks and behaves alike.
 *
 * Writes come in two flavours. A content edit (a row, a solution, a preset) is
 * one undo step: `commitMeta` closes the previous step first. Walkthrough state
 * (the active step, the pointers, a drill answer) is shared with the room but
 * kept out of undo: `setRoomMeta`.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { copyTextToClipboard } from '../interviewControls';
import {
  IDEA_META_VALUE_LIMIT,
  isIdeaRowKey,
  type IdeaNote,
  type IdeaNoteMetaPatch,
} from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import './idea-node-algorithms.css';

type BoardLike = Pick<IdeaNodeBodyProps['board'], 'canEdit' | 'checkpoint' | 'setNoteMeta'>;

/**
 * Parse a JSON array with item-by-item validation. Corrupted or invalid items
 * are dropped or repaired without discarding the rest of the list.
 */
export function readJsonListSafe<T>(
  raw: unknown,
  fallback: readonly T[],
  sanitizeItem: (item: unknown, index: number) => T | null,
): T[] {
  if (typeof raw !== 'string') return [...fallback];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...fallback];
    if (parsed.length === 0) return [];
    const sanitized: T[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = sanitizeItem(parsed[i], i);
      if (item !== null) sanitized.push(item);
    }
    return sanitized.length > 0 ? sanitized : [...fallback];
  } catch {
    return [...fallback];
  }
}

/**
 * Parse a JSON object with field-level merging onto a fallback. Missing or
 * malformed fields inherit fallback values rather than discarding the object.
 */
export function readJsonObjectSafe<T extends object>(
  raw: unknown,
  fallback: T,
  sanitize: (parsed: Record<string, unknown>, fallback: T) => T,
): T {
  if (typeof raw !== 'string') return { ...fallback };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...fallback };
    }
    return sanitize(parsed as Record<string, unknown>, fallback);
  } catch {
    return { ...fallback };
  }
}

/**
 * Rows a list card added that its JSON list lost. An added row also writes its
 * whole value to its own `row-<id>` key: when two people add at once, each
 * rewrites the one list and the room keeps one of them, but both row keys
 * land, so the other row still reads back from its key. `known` holds the
 * list's ids; `parse` returns null for a key that is not a whole row.
 */
export function rowsMissingFromList<T>(
  meta: IdeaNote['meta'],
  known: ReadonlySet<string>,
  parse: (value: Record<string, unknown>, id: string) => T | null,
): T[] {
  const out: T[] = [];
  for (const key of Object.keys(meta).sort()) {
    const id = key.slice('row-'.length);
    const raw = meta[key];
    if (!isIdeaRowKey(key) || known.has(id) || typeof raw !== 'string') continue;
    try {
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const row = parse(value as Record<string, unknown>, id);
      if (row !== null) out.push(row);
    } catch {
      // A tick or malformed value is not a whole row.
    }
  }
  return out;
}

export const isNumberList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'number' && Number.isFinite(item));

/** "3, -1, 4" → [3, -1, 4]; null when any entry is not a number or the list is empty. */
export function parseNumberList(text: string, max = 12): number[] | null {
  const parts = text
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length || parts.length > max) return null;
  const values = parts.map(Number);
  return values.every((value) => Number.isInteger(value) && Math.abs(value) < 1e9) ? values : null;
}

/** One content edit: its own undo step. Read-only viewers write nothing. */
export function commitMeta(board: BoardLike, id: string, patch: IdeaNoteMetaPatch): void {
  if (!board.canEdit) return;
  board.checkpoint();
  board.setNoteMeta(id, patch);
}

/** Walkthrough state the room shares (active step, pointers): synced, not undoable. */
export function setRoomMeta(board: BoardLike, id: string, patch: IdeaNoteMetaPatch): void {
  if (board.canEdit) board.setNoteMeta(id, patch, { untracked: true });
}

/**
 * Commit a JSON list into one meta key. The document refuses an over-limit
 * value outright, so check first and tell the user instead of losing the edit.
 */
export function commitJsonMeta(
  { board, env, note }: Pick<IdeaNodeBodyProps, 'board' | 'env' | 'note'>,
  key: string,
  value: unknown,
  extra: IdeaNoteMetaPatch = {},
): boolean {
  if (!board.canEdit) return false;
  const json = JSON.stringify(value);
  if (json.length > IDEA_META_VALUE_LIMIT) {
    env.notify('This card is full — remove a row or shorten the text first');
    return false;
  }
  commitMeta(board, note.id, { [key]: json, ...extra });
  return true;
}

export function hidesSolutions(env: IdeaNodeBodyProps['env']): boolean {
  return candidatePolicy(env).hideSolutions;
}

/** Copy to the clipboard and flag "Copied" for a moment. */
export function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback((text: string) => {
    void copyTextToClipboard(text).then((ok) => {
      setCopied(ok);
      if (timer.current) clearTimeout(timer.current);
      if (ok) timer.current = setTimeout(() => setCopied(false), 1600);
    });
  }, []);
  return [copied, copy];
}

/** The card zoomed out: one icon, one line, one detail. */
export function AlgoFar({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon;
  title: string;
  detail?: string | undefined;
}) {
  return (
    <div className="idea-algo idea-algo--far">
      <Icon size={22} aria-hidden />
      <strong>{title}</strong>
      {detail ? <span>{detail}</span> : null}
    </div>
  );
}

export function AlgoEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="idea-algo__empty" role="status">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function AlgoButton({
  icon: Icon,
  label,
  title,
  children,
  tone,
  disabled,
  pressed,
  onClick,
}: {
  icon?: LucideIcon | undefined;
  /** Accessible name; required when the button shows only its icon. */
  label?: string | undefined;
  /** Tooltip, when it should differ from `label` (e.g. why the button is disabled). */
  title?: string | undefined;
  children?: ReactNode;
  tone?: 'accent' | 'good' | 'bad' | undefined;
  disabled?: boolean | undefined;
  pressed?: boolean | undefined;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      className={cn('idea-algo__btn', !children && 'idea-algo__btn--icon')}
      data-tone={tone}
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {Icon ? <Icon size={12} aria-hidden /> : null}
      {children}
    </button>
  );
}

/** A row of mutually exclusive choices (mode, preset) as pressed buttons. */
export function AlgoTabs<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: LucideIcon | undefined }[];
  disabled?: boolean | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <div className="idea-algo__tabs" role="group" aria-label={label}>
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={option}
          type="button"
          aria-pressed={value === option}
          disabled={disabled}
          onClick={() => onChange(option)}
        >
          {Icon ? <Icon size={11} aria-hidden /> : null}
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * Text field that commits on blur / Enter (one undo step per edit); Escape
 * commits too and hands focus back to the card (⌘Z reverts). Adopts outside
 * changes unless it holds typed text. A refused draft stays put after Enter
 * (to fix it) but goes back to the saved value on blur or Escape.
 */
export function AlgoInput({
  label,
  value,
  onCommit,
  disabled,
  mono,
  placeholder,
  maxLength = 240,
  className,
}: {
  label: string;
  value: string;
  /** Return false to refuse the value (after telling the person why). */
  onCommit: (value: string) => boolean | void;
  disabled?: boolean | undefined;
  mono?: boolean | undefined;
  placeholder?: string | undefined;
  maxLength?: number | undefined;
  className?: string | undefined;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  // The last draft handed to `onCommit` and its answer: Enter then blur, or
  // Escape then the blur it causes, never commit (or warn) twice.
  const last = useRef<{ draft: string; ok: boolean } | null>(null);
  const base = useRef(value);
  useEffect(() => {
    // A focused field keeps only text the person typed; an untouched one
    // follows a peer's change, so tabbing through never writes stale text back.
    setDraft((current) => (!focused.current || current === base.current ? value : current));
    base.current = value;
  }, [value]);
  /** False when the card refused the draft. */
  const commit = (): boolean => {
    if (draft === value) return true;
    if (last.current?.draft === draft) return last.current.ok;
    const ok = onCommit(draft) !== false;
    last.current = { draft, ok };
    return ok;
  };
  /** Blur / Escape: commit, and show the saved value again unless a fresh commit is on its way. */
  const finish = () => {
    if (draft === value) return;
    const handled = last.current?.draft === draft;
    if (!commit() || handled) setDraft(value);
  };
  return (
    <input
      type="text"
      className={cn('idea-algo__input', mono && 'idea-algo__mono', className)}
      aria-label={label}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      maxLength={maxLength}
      spellCheck={false}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => {
        last.current = null;
        setDraft(event.target.value);
      }}
      onBlur={() => {
        focused.current = false;
        finish();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        } else if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          // Handled here (the board leaves the key alone); a card in edit mode
          // still sees it bubble and leaves edit mode too.
          event.preventDefault();
          finish();
          focusCard(event.currentTarget);
        }
      }}
    />
  );
}

export function AlgoSelect<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  disabled?: boolean | undefined;
  onChange: (value: T) => void;
  className?: string | undefined;
}) {
  return (
    <select
      className={cn('idea-algo__select', className)}
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

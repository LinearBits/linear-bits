import { chordHint } from '@/lib/utils/keyboard';
import { useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CheckIcon } from 'lucide-react';
import { IdeaRichInlineEditor } from './IdeaRichInlineEditor';
import { typedStartFor } from './ideaTypedStart';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import {
  MAX_OPTIONS,
  OPTIONS_TEXT_LIMIT,
  decidedAgo,
  decidedAtOf,
  decisionChoice,
  decisionOptions,
  reconcileDecisionChoice,
  useMinuteClock,
  writeDecisionOptions,
} from './ideaTextHelpers';
import { TextFrame, TextPreview } from './IdeaTextViews';

function DecisionOptionsEditor(props: IdeaNodeBodyProps) {
  const runtime = useAppRuntime();
  const { note, board, setEditing } = props;
  // Seeded once on mount; later remote edits don't yank the caret. The options
  // take the first focus, so a typed first key (type-to-edit) lands here.
  const [typed] = useState(() => typedStartFor(note.id, runtime));
  const [draft, setDraft] = useState(() =>
    (decisionOptions(note).join('\n') + typed).slice(0, OPTIONS_TEXT_LIMIT),
  );
  const listRef = useRef<HTMLTextAreaElement>(null);
  const live = useRef({ note, board });
  live.current = { note, board };
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // A teammate's edit to the options while this editor is open: take it in
  // (caret kept), so the next keystroke here writes on top of their list
  // instead of putting the old one back. This editor's own writes echo back
  // as the same list and change nothing.
  const stored = typeof note.meta.options === 'string' ? note.meta.options : '';
  const seenStored = useRef(stored);
  useEffect(() => {
    if (stored === seenStored.current) return;
    seenStored.current = stored;
    const mine = decisionOptions({ meta: { options: draftRef.current } }).join('\n');
    if (stored === mine) return;
    const list = listRef.current;
    const caret =
      list && document.activeElement === list ? [list.selectionStart, list.selectionEnd] : null;
    setDraft(stored);
    if (list && caret)
      requestAnimationFrame(() =>
        list.setSelectionRange(
          Math.min(caret[0]!, stored.length),
          Math.min(caret[1]!, stored.length),
        ),
      );
  }, [stored]);
  useEffect(() => {
    const list = listRef.current;
    list?.focus();
    if (list && typed) {
      list.setSelectionRange(list.value.length, list.value.length);
      writeDecisionOptions(live.current, list.value, { keepChoice: true });
    }
    // Fixing a typo in the chosen option passes through spellings that are not
    // it; only the list the editor leaves behind can reopen the decision.
    return () => reconcileDecisionChoice(live.current);
  }, [typed]);
  return (
    <div
      className="idea-text idea-text--decision idea-text--editing"
      onBlur={(event) => {
        // Moving between the options and the rationale (or to the card's own
        // toolbar) keeps editing; leaving the card finishes it.
        if (blurLeavesCard(event)) setEditing(false);
      }}
    >
      <textarea
        ref={listRef}
        className="idea-text__options-input"
        aria-label="Decision options, one per line"
        placeholder={'Option A\nOption B'}
        value={draft}
        maxLength={OPTIONS_TEXT_LIMIT}
        onChange={(event) => {
          setDraft(event.target.value);
          writeDecisionOptions({ note, board }, event.target.value, { keepChoice: true });
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' ||
            (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
          ) {
            event.preventDefault();
            setEditing(false);
            focusCard(event.currentTarget);
          }
        }}
      />
      <small className="idea-text__hint">
        One option per line (up to {MAX_OPTIONS}) · {chordHint('⌘⏎')} to finish
      </small>
      <IdeaRichInlineEditor {...props} autoFocus={false} placeholder="Why this decision…" />
    </div>
  );
}

export function DecisionBody(props: IdeaNodeBodyProps) {
  return (
    <TextFrame note={props.note}>
      <DecisionBodyContent {...props} />
    </TextFrame>
  );
}

function DecisionBodyContent(props: IdeaNodeBodyProps) {
  const { note, board, editing, far, onStage = true } = props;
  const options = decisionOptions(note);
  const choice = decisionChoice(note);
  const decidedAt = choice ? decidedAtOf(note) : null;
  // Off screen or zoomed out nobody reads "Decided 3m ago": no ticking there.
  const now = useMinuteClock(decidedAt !== null && !editing && !far && onStage);

  const choose = (option: string) => {
    if (!board.canEdit) return;
    board.checkpoint();
    const next = choice === option ? null : option;
    board.setNoteMeta(note.id, { choice: next, decidedAt: next ? Date.now() : null });
    board.updateNote(note.id, { status: next ? 'done' : 'open' });
  };

  if (editing) return <DecisionOptionsEditor {...props} />;

  return (
    <div className="idea-text idea-text--decision">
      {options.length ? (
        <ul className="idea-text__options" aria-label="Options">
          {options.map((option) => (
            <li key={option}>
              {/* A div, not a <button>: a press that travels drags the card,
                  a press that doesn't picks the option. */}
              <div
                role="button"
                tabIndex={board.canEdit ? 0 : -1}
                className="idea-text__option"
                data-chosen={choice === option || undefined}
                aria-pressed={choice === option}
                aria-disabled={!board.canEdit || undefined}
                title={choice === option ? 'Clear the decision' : 'Decide on this option'}
                onClick={(event) => {
                  event.stopPropagation();
                  choose(option);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  event.stopPropagation();
                  choose(option);
                }}
              >
                {choice === option ? <CheckIcon size={11} aria-hidden /> : <span aria-hidden />}
                {option}
              </div>
            </li>
          ))}
        </ul>
      ) : !note.body.trim() ? (
        <p className="idea-text__body idea-text__body--empty">
          {board.canEdit ? 'Double-click or press Enter to list the options' : 'No options yet.'}
        </p>
      ) : null}
      {decidedAt !== null ? (
        <time
          className="idea-text__decided"
          dateTime={new Date(decidedAt).toISOString()}
          title={new Date(decidedAt).toLocaleString()}
        >
          {decidedAgo(decidedAt, now)}
        </time>
      ) : null}
      {note.body.trim() ? (
        <TextPreview
          note={note}
          far={props.far}
          placeholder=""
          className="idea-text__body idea-text__rationale"
        />
      ) : null}
    </div>
  );
}

export function DecisionBadge({ note }: IdeaNodeBodyProps) {
  const choice = decisionChoice(note);
  const at = decidedAtOf(note);
  return choice ? (
    <span
      className="idea-node__chip idea-node__chip--good"
      title={`Decided: ${choice}${at ? ` · ${new Date(at).toLocaleString()}` : ''}`}
    >
      Decided
    </span>
  ) : null;
}

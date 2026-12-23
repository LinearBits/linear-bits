/** Session notes — agenda, decisions, action items, parking lot, and the asked-question log. */
import { useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  HelpCircleIcon,
  NotebookPenIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { downloadText, newId } from '../shared';
import { useToolkitTool, type ToolkitRoomFacts } from '../toolkitStore';
import { useBoardPeople } from '../useBoardPeople';
import { Btn, ConfirmBtn, EmptyState, RoomStrip, ToolHeader } from '../ui';
import { PinToRailButton } from '../../board/PinToRailButton';
import { ToBoardButton } from '../ToBoardButton';
import { NOTES_LIST_COLOR } from '../toolkitResults';
import {
  NOTES_LISTS,
  NOTES_LIST_META,
  NOTES_TOOL,
  notesToMarkdown,
  type NotesAction,
  type NotesList,
  type NotesState,
} from './notesLogic';
import { isImeComposing } from '@/lib/utils/keyboard';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';

// Matches the reducer's cap, so nothing typed is silently cut.
const MAX_NOTE_LEN = 240;
/** Per-tab composer drafts; the account cleanup clears this prefix on sign-out. */
const NOTES_DRAFT_PREFIX = 'linear_notes_draft_';

function readDraft(key: string): string {
  try {
    return (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null) ?? '';
  } catch {
    return '';
  }
}

function ListCard({
  list,
  state,
  room,
  dispatch,
}: {
  list: NotesList;
  state: NotesState;
  room: ToolkitRoomFacts;
  dispatch: (action: NotesAction) => void;
}) {
  const meta = NOTES_LIST_META[list];
  const items = state[list];
  const owners = useBoardPeople(room.peers).people;
  // One draft per room: text typed for room A's decisions must not turn up in
  // room B's composer.
  const draftKey = `${NOTES_DRAFT_PREFIX}${room.roomCode ?? 'solo'}_${list}`;

  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [draftFor, setDraftFor] = useState(draftKey);
  if (draftFor !== draftKey) {
    setDraftFor(draftKey);
    setDraft(readDraft(draftKey));
  }
  const [owner, setOwner] = useState('');

  const updateDraft = (val: string) => {
    setDraft(val);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(draftKey, val);
      }
    } catch {
      // Storage unavailable
    }
  };

  const insertFormat = (prefix: string, suffix: string = '') => {
    const next = `${draft}${prefix}${suffix}`;
    updateDraft(next.slice(0, MAX_NOTE_LEN));
  };

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > MAX_NOTE_LEN) return;
    dispatch({
      type: 'add',
      list,
      id: newId(),
      text: trimmed.slice(0, MAX_NOTE_LEN),
      ...(meta.owners ? { ownerName: owner } : {}),
    });
    setDraft('');
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(draftKey);
      }
    } catch {
      // Storage unavailable
    }
  };

  const done = items.filter((item) => item.done).length;
  return (
    <section className="tk-card" aria-label={meta.title}>
      <div className="tk-card-head">
        <div className="tk-stack" style={{ gap: 0 }}>
          <h4>{meta.title}</h4>
          <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{meta.hint}</span>
        </div>
        <span className="tk-row">
          {meta.checkable && items.length > 0 ? (
            <span className="tk-label">
              {done} / {items.length}
            </span>
          ) : null}
          {room.isHost && items.length > 0 ? (
            <ConfirmBtn
              size="sm"
              variant="ghost"
              aria-label={`Clear ${meta.title}`}
              confirmLabel="Clear?"
              onConfirm={() => dispatch({ type: 'clear', list })}
            >
              <Trash2Icon size={12} />
            </ConfirmBtn>
          ) : null}
        </span>
      </div>

      <div className="tk-composer">
        <input
          className="tk-input is-sm"
          placeholder={`Add to ${meta.title.toLowerCase()}…`}
          aria-label={`Add to ${meta.title}`}
          value={draft}
          maxLength={MAX_NOTE_LEN}
          onChange={(event) => updateDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeComposing(event)) submit();
          }}
        />
        {meta.owners ? (
          <select
            className="tk-select"
            style={{ width: 130, minHeight: 28, fontSize: 12 }}
            aria-label="Owner"
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
          >
            <option value="">Unassigned</option>
            {owners.map((person) => (
              <option key={person.id} value={person.name}>
                {person.name}
              </option>
            ))}
          </select>
        ) : null}
        <Btn
          size="sm"
          variant="primary"
          className="is-icon"
          aria-label={`Add to ${meta.title}`}
          disabled={!draft.trim() || draft.length > MAX_NOTE_LEN}
          onClick={submit}
        >
          <PlusIcon size={13} />
        </Btn>
      </div>
      <div
        className="tk-format-bar flex items-center justify-between text-xs text-ink3"
        // Clicking a format button keeps the caret in the input (Safari would drop focus and hide the bar).
        onMouseDown={(event) => event.preventDefault()}
      >
        <div className="flex items-center gap-1">
          <span>Format:</span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => insertFormat('**', '**')}
            title="Bold"
            aria-label="Bold"
            className="rounded border border-edge bg-panel2 px-1 py-0.5 font-bold hover:bg-panel hover:text-ink"
          >
            B
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => insertFormat('`', '`')}
            title="Code"
            aria-label="Code"
            className="rounded border border-edge bg-panel2 px-1 py-0.5 font-mono hover:bg-panel hover:text-ink"
          >
            ` `
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => insertFormat('- ')}
            title="Bullet item"
            aria-label="Bullet item"
            className="rounded border border-edge bg-panel2 px-1 py-0.5 hover:bg-panel hover:text-ink"
          >
            •
          </button>
        </div>
        {draft.length > 0 && (
          <span className="tabular-nums font-mono">
            {draft.length}/{MAX_NOTE_LEN}
          </span>
        )}
      </div>
      {/* An empty list is just its composer: the placeholder says what goes here. */}
      {items.length === 0 ? null : (
        <ul className="tk-list">
          {items.map((item, index) => {
            const mine = item.authorId === room.selfId;
            return (
              <li key={item.id} className={`tk-list-item ${item.done ? 'is-done' : ''}`}>
                {meta.checkable ? (
                  <input
                    type="checkbox"
                    checked={item.done}
                    aria-label={`Mark done: ${item.text}`}
                    onChange={() => dispatch({ type: 'toggle', list, id: item.id })}
                  />
                ) : (
                  <span aria-hidden style={{ color: 'var(--text-3)', fontSize: 11, paddingTop: 2 }}>
                    {index + 1}.
                  </span>
                )}
                <span className="tk-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <span className="tk-list-item__text">{item.text}</span>
                  <span className="tk-list-item__meta">
                    <span>{mine ? 'You' : item.authorName}</span>
                    {item.ownerName ? <span className="tk-tag">@{item.ownerName}</span> : null}
                  </span>
                </span>
                <span className="tk-list-item__tools">
                  {room.isHost ? (
                    <>
                      <Btn
                        size="sm"
                        variant="ghost"
                        className="is-icon"
                        aria-label="Move up"
                        disabled={index === 0}
                        onClick={() =>
                          dispatch({ type: 'move', list, id: item.id, direction: 'up' })
                        }
                      >
                        <ArrowUpIcon size={12} />
                      </Btn>
                      <Btn
                        size="sm"
                        variant="ghost"
                        className="is-icon"
                        aria-label="Move down"
                        disabled={index === items.length - 1}
                        onClick={() =>
                          dispatch({ type: 'move', list, id: item.id, direction: 'down' })
                        }
                      >
                        <ArrowDownIcon size={12} />
                      </Btn>
                    </>
                  ) : null}
                  {mine || room.isHost ? (
                    <Btn
                      size="sm"
                      variant="ghost"
                      className="is-icon"
                      aria-label={`Remove: ${item.text}`}
                      onClick={() => dispatch({ type: 'remove', list, id: item.id })}
                    >
                      <Trash2Icon size={12} />
                    </Btn>
                  ) : null}
                  <ToBoardButton
                    label={`Add to the board: ${item.text}`}
                    notes={() => [
                      {
                        title: meta.title,
                        body: item.text,
                        tags: [list],
                        color: NOTES_LIST_COLOR[list],
                      },
                    ]}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function SessionNotes() {
  const { state, dispatch, room } = useToolkitTool(NOTES_TOOL);
  const { copied, copy } = useCopyFeedback(2000);
  const exportMarkdown = async () => {
    await copy(notesToMarkdown(state));
  };
  return (
    <div className="tk-tool" role="region" aria-label="Session notes">
      <ToolHeader
        icon={NotebookPenIcon}
        badge="Session notes"
        title="Agenda, decisions, actions, parking lot"
        blurb="A shared running record everyone can add to. Questions you ask from the question bank land here too."
        actions={
          <>
            <span className="flex items-center gap-1.5 px-1 font-mono text-xs font-medium text-good">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-good" /> Auto-saved
            </span>
            <PinToRailButton tool="notes" />
            <Btn onClick={() => void exportMarkdown()}>
              {copied ? <CheckIcon size={14} /> : <ClipboardCopyIcon size={14} />}{' '}
              {copied ? 'Copied' : 'Copy markdown'}
            </Btn>
            <Btn
              className="is-icon"
              aria-label="Download markdown"
              onClick={() => downloadText('session-notes.md', notesToMarkdown(state))}
            >
              <DownloadIcon size={14} />
            </Btn>
          </>
        }
      />
      <RoomStrip
        room={room}
        hint="Solo — prepare the agenda now; going live shares it with everyone."
      />
      <div className="tk-notes-grid">
        {NOTES_LISTS.map((list) => (
          <ListCard key={list} list={list} state={state} room={room} dispatch={dispatch} />
        ))}
      </div>
      <section className="tk-card is-soft" aria-label="Questions asked">
        <div className="tk-card-head">
          <h4>
            <HelpCircleIcon
              size={14}
              aria-hidden
              style={{ verticalAlign: '-2px', marginRight: 4 }}
            />
            Questions asked
          </h4>
          <span className="tk-label">{state.asked.length}</span>
        </div>
        {state.asked.length === 0 ? (
          <EmptyState>
            Use “Ask in session” on a Question Bank card to log it here with a timestamp.
          </EmptyState>
        ) : (
          <div className="tk-asked">
            {state.asked.map((entry) => (
              <div key={entry.id} className="tk-asked__item">
                <span className="tk-asked__time">
                  {new Date(entry.at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span>
                  {entry.text}
                  <span style={{ color: 'var(--text-3)', fontSize: 11 }}> — {entry.byName}</span>
                </span>
                {room.isHost ? (
                  <Btn
                    size="sm"
                    variant="ghost"
                    className="is-icon"
                    aria-label="Remove from asked log"
                    onClick={() => dispatch({ type: 'unask', id: entry.id })}
                  >
                    <Trash2Icon size={12} />
                  </Btn>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

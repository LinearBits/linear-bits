/** Retro board — everyone adds cards, dot-votes, then the room discusses and logs actions. */
import { useEffect, useRef, useState } from 'react';
import {
  CheckIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  VoteIcon,
} from 'lucide-react';
import { downloadText, newId } from '../shared';
import { useToolkitTool } from '../toolkitStore';
import { useBoardPeople } from '../useBoardPeople';
import { Btn, ConfirmBtn, DraftInput, EmptyState, RoomStrip, ToolHeader } from '../ui';
import { cn } from '@/lib/utils/cn';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { recallEcho, rememberEcho, useEchoVersion } from '../privateEcho';
import {
  RETRO_TEMPLATES,
  RETRO_TOOL,
  cardVotes,
  retroMasked,
  retroToMarkdown,
  votesUsed,
  type RetroCard,
  type RetroPhase,
} from './retroLogic';
import { RetroCardComposer, RetroCardView } from './RetroCardView';
import { isImeComposing } from '@/lib/utils/keyboard';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';

const PHASES: { id: RetroPhase; label: string; icon: typeof PencilIcon }[] = [
  { id: 'write', label: 'Write', icon: PencilIcon },
  { id: 'vote', label: 'Vote', icon: VoteIcon },
  { id: 'discuss', label: 'Discuss', icon: MessageSquareIcon },
];

const isText = (value: unknown): value is string => typeof value === 'string';

/** New action item: its own draft, so typing re-renders the composer, not the board. */
function ActionComposer({
  peers,
  onAdd,
}: {
  peers: readonly { id: string; name: string }[];
  onAdd: (text: string, ownerName: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [owner, setOwner] = useState('');
  const owners = useBoardPeople(peers).people;
  const add = () => {
    if (!draft.trim()) return;
    onAdd(draft, owner);
    setDraft('');
  };
  return (
    <div className="tk-composer">
      <input
        className="tk-input"
        placeholder="What will we do about it?"
        aria-label="New action item"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !isImeComposing(event)) add();
        }}
      />
      <select
        className="tk-select"
        style={{ width: 160 }}
        aria-label="Owner"
        value={owner}
        onChange={(event) => setOwner(event.target.value)}
      >
        <option value="">No owner</option>
        {owners.map((person) => (
          <option key={person.id} value={person.name}>
            {person.name}
          </option>
        ))}
      </select>
      <Btn variant="primary" disabled={!draft.trim()} onClick={add}>
        <PlusIcon size={14} /> Add
      </Btn>
    </div>
  );
}

export function RetroBoard() {
  const runtime = useAppRuntime();
  const { state, dispatch, room } = useToolkitTool(RETRO_TOOL);
  const { copied, copy } = useCopyFeedback(2000);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  const used = votesUsed(state, room.selfId);
  const votesLeft = Math.max(0, state.votesPerPerson - used);
  const canVote = state.phase === 'vote';
  const maskOthers = retroMasked(state);
  // Blind cards reach guests without their words; an author reads its own back
  // from what it typed here.
  useEchoVersion(runtime);
  const withOwnText = (card: RetroCard): RetroCard =>
    card.text || card.authorId !== room.selfId
      ? card
      : { ...card, text: recallEcho(`retro:${card.id}`, isText, runtime) ?? '' };

  // Past blind writing every card reads back in full, so an empty one lost its
  // words when a guest took the host seat mid-write (the room only ever held
  // the blanks). Its author still has them here: put them back, once per card.
  const restored = useRef(new Set<string>());
  useEffect(() => {
    if (maskOthers) return;
    for (const card of state.cards) {
      if (card.text || card.authorId !== room.selfId || restored.current.has(card.id)) continue;
      const text = recallEcho(`retro:${card.id}`, isText, runtime);
      if (!text) continue;
      restored.current.add(card.id);
      dispatch({ type: 'editCard', id: card.id, text });
    }
  }, [maskOthers, runtime, state.cards, room.selfId, dispatch]);

  const exportMarkdown = async () => {
    await copy(retroToMarkdown(state));
  };

  const addAction = (text: string, ownerName: string) =>
    dispatch({ type: 'addAction', id: newId(), text, ownerName });

  const sortedCards = (columnId: string) =>
    state.cards
      .filter((card) => card.columnId === columnId)
      .map((card) => ({ card: withOwnText(card), votes: cardVotes(state, card.id) }))
      .sort(
        (a, b) =>
          (state.phase === 'discuss' ? b.votes - a.votes : 0) ||
          a.card.createdAt - b.card.createdAt,
      );

  return (
    <div className="tk-tool" role="region" aria-label="Retro board">
      <ToolHeader
        icon={LayoutGridIcon}
        badge="Retro board"
        title={
          titleDraft !== null ? (
            <input
              className="tk-input"
              aria-label="Board title"
              autoFocus
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => {
                dispatch({ type: 'setTitle', title: titleDraft });
                setTitleDraft(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !isImeComposing(event))
                  (event.target as HTMLInputElement).blur();
                if (event.key === 'Escape') setTitleDraft(null);
              }}
            />
          ) : (
            state.title
          )
        }
        blurb={
          <>
            Write cards, dot-vote the ones that matter, then turn the top themes into action items.
            {room.isHost && titleDraft === null ? (
              <>
                {' '}
                <button
                  tabIndex={0}
                  type="button"
                  className="tk-btn is-ghost is-sm"
                  onClick={() => setTitleDraft(state.title)}
                >
                  <PencilIcon size={11} /> Rename
                </button>
              </>
            ) : null}
          </>
        }
        actions={
          <>
            <Btn disabled={maskOthers} onClick={() => void exportMarkdown()}>
              {copied ? <CheckIcon size={14} /> : <ClipboardCopyIcon size={14} />}{' '}
              {copied ? 'Copied' : 'Copy markdown'}
            </Btn>
            <Btn
              className="is-icon"
              aria-label="Download markdown"
              disabled={maskOthers}
              onClick={() => downloadText('retro.md', retroToMarkdown(state))}
            >
              <DownloadIcon size={14} />
            </Btn>
            {room.isHost ? (
              <ConfirmBtn
                disabled={state.cards.length === 0 && state.actions.length === 0}
                confirmLabel="Clear every card?"
                onConfirm={() => dispatch({ type: 'clearBoard' })}
              >
                <Trash2Icon size={14} /> Clear board
              </ConfirmBtn>
            ) : null}
          </>
        }
      />

      <div className="tk-row is-between">
        <RoomStrip
          room={room}
          hint="Solo — draft your own cards now; go live to run the retro with the team."
        />
        <span className="tk-row">
          {room.isHost ? (
            <>
              <select
                className="tk-select"
                style={{ width: 'auto' }}
                aria-label="Retro template"
                value={state.templateId}
                onChange={(event) =>
                  dispatch({ type: 'setTemplate', templateId: event.target.value })
                }
              >
                {RETRO_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.label}
                  </option>
                ))}
              </select>
              <Btn
                size="sm"
                aria-pressed={state.blind}
                title="Blind writing hides other people's cards until voting starts"
                onClick={() => dispatch({ type: 'setBlind', blind: !state.blind })}
              >
                {state.blind ? <EyeOffIcon size={13} /> : <EyeIcon size={13} />}{' '}
                {state.blind ? 'Blind writing on' : 'Blind writing off'}
              </Btn>
              <label className="tk-row" style={{ gap: 4, fontSize: 12 }}>
                Votes each
                <DraftInput
                  className="tk-input is-sm is-number"
                  type="number"
                  min={1}
                  max={10}
                  aria-label="Votes per person"
                  value={state.votesPerPerson}
                  onCommit={(text) => {
                    if (text.trim()) dispatch({ type: 'setVotesPerPerson', count: Number(text) });
                  }}
                />
              </label>
            </>
          ) : null}
          <div className="tk-retro-phases" role="tablist" aria-label="Retro phase">
            {PHASES.map((phase) => {
              const Icon = phase.icon;
              return (
                <button
                  tabIndex={!room.isHost ? -1 : 0}
                  key={phase.id}
                  type="button"
                  role="tab"
                  aria-selected={state.phase === phase.id}
                  className={`tk-retro-phase ${state.phase === phase.id ? 'is-active' : ''}`}
                  disabled={!room.isHost}
                  onClick={() => dispatch({ type: 'setPhase', phase: phase.id })}
                >
                  <Icon size={13} aria-hidden /> {phase.label}
                </button>
              );
            })}
          </div>
        </span>
      </div>

      {canVote ? (
        <p className="tk-note" role="status">
          <VoteIcon size={13} aria-hidden /> Voting — you have {votesLeft} of {state.votesPerPerson}{' '}
          votes left
          <span className="tk-dots" aria-hidden>
            {Array.from({ length: state.votesPerPerson }, (_, i) => (
              <span key={i} className={`tk-dots__dot ${i < votesLeft ? 'is-left' : ''}`} />
            ))}
          </span>
        </p>
      ) : null}

      <div className="tk-retro-columns">
        {state.columns.map((column) => {
          const cards = sortedCards(column.id);
          return (
            <section
              key={column.id}
              className="tk-retro-column"
              style={{ ['--tk-accent' as string]: column.accent }}
              aria-label={column.title}
            >
              <div className="tk-row">
                <div className="tk-retro-column__head">
                  <strong>{column.title}</strong>
                  <small>{column.hint}</small>
                </div>
                <span className="tk-retro-column__count rounded-full border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs font-semibold text-ink2 shadow-theme-xs">
                  {cards.length}
                </span>
              </div>
              {state.phase === 'write' ? (
                <RetroCardComposer
                  column={column}
                  onAdd={(text) => {
                    const id = newId();
                    rememberEcho(`retro:${id}`, text, runtime);
                    dispatch({ type: 'addCard', id, columnId: column.id, text });
                  }}
                />
              ) : null}
              <div className="tk-retro-cards">
                {/* While writing, the composer above is the empty state. */}
                {cards.length === 0 && state.phase !== 'write' ? (
                  <EmptyState>No cards in this column.</EmptyState>
                ) : null}
                {cards.map(({ card, votes }) => {
                  const mine = card.authorId === room.selfId;
                  return (
                    <RetroCardView
                      key={card.id}
                      card={card}
                      column={column}
                      columns={state.columns}
                      mine={mine}
                      // Editing would put a hidden card's words in the facilitator's box.
                      canEdit={mine || (room.isHost && !maskOthers)}
                      masked={maskOthers && !mine}
                      votes={votes}
                      myVotes={state.votes[room.selfId]?.[card.id] ?? 0}
                      canVote={canVote}
                      votesLeft={votesLeft}
                      onEdit={(text) => {
                        if (mine) rememberEcho(`retro:${card.id}`, text, runtime);
                        dispatch({ type: 'editCard', id: card.id, text });
                      }}
                      onRemove={() => dispatch({ type: 'removeCard', id: card.id })}
                      onMove={(columnId) => dispatch({ type: 'moveCard', id: card.id, columnId })}
                      onVote={() => dispatch({ type: 'vote', cardId: card.id })}
                      onUnvote={() => dispatch({ type: 'unvote', cardId: card.id })}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <section className="tk-card" aria-label="Action items">
        <div className="tk-card-head">
          <div className="flex items-center gap-2">
            <h4>Action items</h4>
            <span className="rounded-full border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs font-semibold text-ink2 shadow-theme-xs">
              {state.actions.filter((item) => item.done).length} / {state.actions.length}
            </span>
          </div>
        </div>
        <ActionComposer peers={room.peers} onAdd={addAction} />
        {state.actions.length === 0 ? (
          <EmptyState>No action items yet — the best retros end with two or three.</EmptyState>
        ) : (
          <ul className="tk-list">
            {state.actions.map((item) => (
              <li
                key={item.id}
                className={cn(
                  'tk-list-item transition-all duration-200',
                  item.done && 'is-done opacity-60',
                )}
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  aria-label={`Mark done: ${item.text}`}
                  disabled={!room.isHost && item.authorId !== room.selfId}
                  onChange={() => dispatch({ type: 'toggleAction', id: item.id })}
                />
                <span
                  className={cn(
                    'tk-list-item__text transition-all duration-200',
                    item.done && 'line-through text-ink3',
                  )}
                >
                  {item.text}
                </span>
                {item.ownerName ? (
                  <span className="tk-tag flex items-center gap-1.5 rounded-full border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs text-ink2">
                    <span className="grid size-3.5 place-items-center rounded-full bg-accent/20 text-xs font-bold text-accent">
                      {item.ownerName.charAt(0).toUpperCase()}
                    </span>
                    @{item.ownerName}
                  </span>
                ) : null}
                {room.isHost ? (
                  <span className="tk-list-item__tools">
                    <Btn
                      size="sm"
                      variant="ghost"
                      className="is-icon"
                      aria-label="Remove action item"
                      onClick={() => dispatch({ type: 'removeAction', id: item.id })}
                    >
                      <Trash2Icon size={12} />
                    </Btn>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon, VoteIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { Btn } from '../ui';
import { ToBoardButton } from '../ToBoardButton';
import type { RetroCard, RetroColumn } from './retroLogic';

const MAX_CARD_LEN = 280;

export function RetroCardComposer({
  column,
  onAdd,
}: {
  column: RetroColumn;
  onAdd: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > MAX_CARD_LEN) return;
    onAdd(trimmed.slice(0, MAX_CARD_LEN));
    setDraft('');
  };
  const isNearLimit = draft.length > MAX_CARD_LEN - 30;
  const isOverLimit = draft.length > MAX_CARD_LEN;

  return (
    <div className="tk-composer">
      <div className="relative min-w-0 flex-1">
        <textarea
          className="tk-textarea w-full"
          rows={2}
          style={{ minHeight: 44 }}
          placeholder={`Add to ${column.title}…`}
          aria-label={`Add card to ${column.title}`}
          value={draft}
          maxLength={MAX_CARD_LEN}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !isImeComposing(event)) {
              event.preventDefault();
              submit();
            }
          }}
        />
        {draft.length > 0 && (
          <span
            className={cn(
              'absolute bottom-1.5 right-2 font-mono text-xs tabular-nums',
              isOverLimit ? 'font-bold text-bad' : isNearLimit ? 'text-amber-500' : 'text-ink3',
            )}
          >
            {draft.length}/{MAX_CARD_LEN}
          </span>
        )}
      </div>
      <Btn
        variant="primary"
        className="is-icon"
        aria-label={`Add card to ${column.title}`}
        disabled={!draft.trim() || isOverLimit}
        onClick={submit}
      >
        <PlusIcon size={15} />
      </Btn>
    </div>
  );
}

export function RetroCardView({
  card,
  column,
  mine,
  canEdit,
  masked,
  votes,
  myVotes,
  canVote,
  votesLeft,
  columns,
  onEdit,
  onRemove,
  onMove,
  onVote,
  onUnvote,
}: {
  card: RetroCard;
  column: RetroColumn;
  mine: boolean;
  canEdit: boolean;
  masked: boolean;
  votes: number;
  myVotes: number;
  canVote: boolean;
  votesLeft: number;
  columns: RetroColumn[];
  onEdit: (text: string) => void;
  onRemove: () => void;
  onMove: (columnId: string) => void;
  onVote: () => void;
  onUnvote: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card.text);
  return (
    <article
      className={`tk-retro-card ${mine ? 'is-mine' : ''} ${masked ? 'is-masked' : ''}`}
      style={{ ['--tk-accent' as string]: column.accent }}
    >
      {editing ? (
        <div className="tk-composer">
          <textarea
            className="tk-textarea"
            rows={2}
            value={draft}
            aria-label="Edit card"
            onChange={(event) => setDraft(event.target.value)}
          />
          <span className="tk-stack" style={{ gap: 4 }}>
            <Btn
              size="sm"
              variant="primary"
              className="is-icon"
              aria-label="Save card"
              onClick={() => {
                onEdit(draft);
                setEditing(false);
              }}
            >
              <CheckIcon size={13} />
            </Btn>
            <Btn
              size="sm"
              className="is-icon"
              aria-label="Cancel edit"
              onClick={() => setEditing(false)}
            >
              <XIcon size={13} />
            </Btn>
          </span>
        </div>
      ) : (
        <div className="tk-retro-card__text">
          {masked
            ? 'Hidden until the writing phase ends'
            : card.text || 'Written blind before the host changed — only its author can restore it'}
        </div>
      )}
      <div className="tk-retro-card__foot">
        <span>{mine ? 'You' : card.authorName}</span>
        {canVote || votes > 0 ? (
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'tk-vote-btn transition-all active:scale-95',
              myVotes > 0 && 'is-mine',
              votesLeft <= 0 && myVotes === 0 && 'cursor-not-allowed opacity-40',
            )}
            aria-label={`${votes} ${votes === 1 ? 'vote' : 'votes'}${
              canVote
                ? votesLeft > 0
                  ? ', add a vote'
                  : myVotes > 0
                    ? ', remove my vote'
                    : ', no votes left'
                : ''
            }`}
            disabled={!canVote || (votesLeft <= 0 && myVotes === 0)}
            onClick={() => (votesLeft > 0 ? onVote() : myVotes > 0 ? onUnvote() : undefined)}
            title={
              canVote
                ? votesLeft > 0
                  ? 'Add a vote'
                  : myVotes > 0
                    ? 'Remove my vote'
                    : 'No votes left'
                : undefined
            }
          >
            <VoteIcon size={12} aria-hidden /> {votes}
            {myVotes > 0 ? <span aria-hidden> · you {myVotes}</span> : null}
          </button>
        ) : null}
        {canVote && myVotes > 0 && votesLeft > 0 ? (
          <Btn size="sm" variant="ghost" aria-label="Remove one of my votes" onClick={onUnvote}>
            −1
          </Btn>
        ) : null}
        {canEdit && !editing ? (
          <span className="tk-retro-card__tools">
            <select
              className="tk-select"
              style={{ minHeight: 24, padding: '0 4px', fontSize: 11, width: 'auto' }}
              aria-label="Move card to column"
              value={card.columnId}
              onChange={(event) => onMove(event.target.value)}
            >
              {columns.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
            <Btn
              size="sm"
              variant="ghost"
              className="is-icon"
              aria-label="Edit card"
              onClick={() => {
                setDraft(card.text);
                setEditing(true);
              }}
            >
              <PencilIcon size={12} />
            </Btn>
            <ToBoardButton
              label={`Add to the board: ${card.text}`}
              notes={() => [
                {
                  title: column.title,
                  body: card.text,
                  tags: ['retro', column.title.toLowerCase()],
                  color: 'amber',
                },
              ]}
            />
            <Btn
              size="sm"
              variant="ghost"
              className="is-icon"
              aria-label="Remove card"
              onClick={onRemove}
            >
              <Trash2Icon size={12} />
            </Btn>
          </span>
        ) : null}
      </div>
    </article>
  );
}

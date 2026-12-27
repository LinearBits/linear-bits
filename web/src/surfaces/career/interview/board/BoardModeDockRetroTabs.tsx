import { useEffect, useMemo, useState } from 'react';
import {
  CheckIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  Trash2Icon,
  VoteIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { useToolkitTool } from '../toolkit/toolkitStore';
import { TOOLKIT_COPY, TOOLKIT_ICONS } from '../toolkit/toolkitCatalog';
import { toolResults } from '../toolkit/toolkitResults';
import { RETRO_TOOL, cardVotes, retroToMarkdown } from '../toolkit/retro/retroLogic';
import { copyText, newId } from '../toolkit/shared';
import { toolResultNotes, useBoardPush } from './boardPushFeedback';

export function RetroRevealTab() {
  const { state, dispatch, room } = useToolkitTool(RETRO_TOOL);
  const canControl = room.isHost;

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div>
          <h4 className="text-sm font-semibold text-text">Facilitator phase control</h4>
          <p className="text-xs text-text-3">
            Blind writing and phases for the Retro Board tool&apos;s cards (not the canvas notes).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canControl && (
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition',
                state.blind
                  ? 'bg-amber-500/15 text-amber-600 hover:bg-amber-500/25 dark:text-amber-400'
                  : 'bg-mint-500/15 text-mint-600 hover:bg-mint-500/25 dark:text-mint-400',
              )}
              onClick={() => dispatch({ type: 'setBlind', blind: !state.blind })}
            >
              {state.blind ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              {state.blind ? 'Blind writing on' : 'Cards revealed'}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(['write', 'vote', 'discuss'] as const).map((phase) => {
          const isActive = state.phase === phase;
          const labels = {
            write: '1. Write phase',
            vote: '2. Dot voting',
            discuss: '3. Group discussion',
          };
          const hints = {
            write: 'Teammates add cards to the Retro Board tool’s columns.',
            vote: `Dot-voting active (${state.votesPerPerson} votes per person).`,
            discuss: 'Discuss top-voted topics and assign action items.',
          };

          return (
            <button
              tabIndex={!canControl ? -1 : 0}
              key={phase}
              type="button"
              disabled={!canControl}
              className={cn(
                'flex flex-col gap-1 rounded-xl border p-3 text-left transition',
                isActive
                  ? 'border-accent bg-accent/10 shadow-sm'
                  : 'border-border/70 bg-panel2/50 hover:bg-panel2',
              )}
              onClick={() => dispatch({ type: 'setPhase', phase })}
            >
              <div className="flex items-center justify-between text-xs font-bold text-text">
                <span>{labels[phase]}</span>
                {isActive && <CheckIcon size={14} className="text-accent" />}
              </div>
              <span className="text-[length:var(--fs-tight)] leading-relaxed text-text-3">
                {hints[phase]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RetroTallyTab() {
  const { state, dispatch, room } = useToolkitTool(RETRO_TOOL);
  const canControl = room.isHost;

  const rankedCards = useMemo(() => {
    return [...state.cards]
      .map((c) => ({
        ...c,
        votes: cardVotes(state, c.id),
      }))
      .filter((c) => c.votes > 0)
      .sort((a, b) => b.votes - a.votes);
  }, [state]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-text">Dot-vote tally</h4>
          <p className="text-xs text-text-3">
            Dot votes on the Retro Board tool&apos;s cards. Votes on canvas cards rank in the
            Outline&apos;s Voted filter.
          </p>
        </div>
        {canControl && (
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-text-2">
              <span>Votes per person:</span>
              <select
                className="rounded border border-border bg-panel px-2 py-0.5 text-xs text-text"
                value={state.votesPerPerson}
                onChange={(e) =>
                  dispatch({ type: 'setVotesPerPerson', count: parseInt(e.target.value, 10) })
                }
              >
                {[3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {rankedCards.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-xs text-text-3">
            No votes on the Retro Board tool yet. Switch to the dot voting phase on the Blind /
            reveal tab.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {rankedCards.map((card, idx) => (
              <div
                key={card.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-panel2/60 p-2.5 text-xs"
              >
                <div className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 font-mono text-[length:var(--fs-tight)] font-bold text-accent">
                    {idx + 1}
                  </span>
                  <span className="text-text">{card.text}</span>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded bg-accent/20 px-1.5 py-0.5 font-mono font-semibold text-accent">
                  <VoteIcon size={11} /> {card.votes}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function RetroExportTab() {
  const { state, dispatch } = useToolkitTool(RETRO_TOOL);
  const [newAction, setNewAction] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const board = useBoardPush();
  const Results = board.landed ? CheckIcon : TOOLKIT_ICONS.results;

  const handleAdd = () => {
    if (!newAction.trim()) return;
    dispatch({
      type: 'addAction',
      id: newId(),
      text: newAction.trim(),
      ownerName: newOwner.trim() || 'Team',
    });
    setNewAction('');
    setNewOwner('');
  };

  const handleExportMarkdown = () => {
    void copyText(retroToMarkdown(state)).then((ok) => {
      setCopied(ok);
      if (!ok) board.say("Couldn't copy to the clipboard");
    });
  };

  const handleToBoard = () => {
    const results = toolResults('retro', { retro: state });
    if (!results.cards.length) board.say(results.empty ?? 'Nothing to share yet');
    else board.push(toolResultNotes('retro', results));
  };

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-text">Retrospective action items</h4>
          <p className="text-xs text-text-3">Commit to concrete owners and takeaways.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-text hover:bg-panel2"
            title="Put the action items and top-voted cards on the board as cards"
            onClick={handleToBoard}
          >
            <Results size={13} aria-hidden />
            <span role={board.feedback ? 'status' : undefined}>
              {board.feedback ?? TOOLKIT_COPY.results}
            </span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-text hover:bg-panel2"
            onClick={handleExportMarkdown}
          >
            {copied ? <CheckIcon size={13} aria-hidden /> : <DownloadIcon size={13} aria-hidden />}
            {copied ? 'Copied' : 'Copy Markdown'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          aria-label="New action item"
          placeholder="New action item"
          className="flex-1 rounded-lg border border-border bg-panel px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
          value={newAction}
          onChange={(e) => setNewAction(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && handleAdd()}
        />
        <input
          type="text"
          aria-label="Action item owner (optional)"
          placeholder="Owner (optional)"
          className="w-32 rounded-lg border border-border bg-panel px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
          value={newOwner}
          onChange={(e) => setNewOwner(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && handleAdd()}
        />
        <button
          tabIndex={0}
          type="button"
          className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-50"
          disabled={!newAction.trim()}
          onClick={handleAdd}
        >
          <PlusIcon size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {state.actions.length === 0 ? (
          <div className="flex h-24 items-center justify-center text-xs text-text-3">
            No action items recorded yet.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {state.actions.map((action) => (
              <div
                key={action.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-panel2/40 px-3 py-2 text-xs"
              >
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={action.done}
                    onChange={() => dispatch({ type: 'toggleAction', id: action.id })}
                    className="rounded border-border text-accent focus:ring-accent"
                  />
                  <span className={cn('text-text', action.done && 'line-through opacity-60')}>
                    {action.text}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-panel px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold text-text-2">
                    {action.ownerName}
                  </span>
                  <button
                    tabIndex={0}
                    type="button"
                    className="text-text-3 hover:text-bad"
                    onClick={() => dispatch({ type: 'removeAction', id: action.id })}
                    aria-label="Remove action item"
                  >
                    <Trash2Icon size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

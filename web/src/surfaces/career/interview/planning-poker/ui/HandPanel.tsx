/**
 * Your hand, as a side-rail card: the scoring cards you vote with, a compact
 * complexity readout that lights up once a size is on the table, and the deck
 * switcher. Lives in the details rail — the canvas stays pure atom.
 */
import { useState } from 'react';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EyeIcon,
  HelpCircleIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  XIcon,
} from 'lucide-react';
import { DisableInteraction } from '@linearbits/design/ui/DisableInteraction';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import { POKER_DECKS, type PokerDeckId } from '../decks';
import { isSpecialCard, type PokerStats, type VoteConfidence } from '../logic';
import { COMPLEXITY_STYLE, bandForFace } from '../complexity';
import { CustomDeckEditor } from './CustomDeckEditor';

const DECKS: Exclude<PokerDeckId, 'custom'>[] = [
  'fibonacci',
  'modified-fibonacci',
  'powers-of-two',
  'sequential',
  'tshirt',
];

const TSHIRT_MATRIX = [
  { size: 'XS', points: '1', time: '< 2 hours', desc: 'Trivial copy, styling polish, typo fix' },
  { size: 'S', points: '2', time: 'Half day', desc: 'Straightforward component or minor endpoint' },
  {
    size: 'M',
    points: '3',
    time: '1–2 days',
    desc: 'Standard feature with isolated logic and unit tests',
  },
  {
    size: 'L',
    points: '5',
    time: '3–5 days',
    desc: 'Complex flow, architectural changes, schema update',
  },
  {
    size: 'XL',
    points: '8',
    time: 'Full sprint',
    desc: 'Large epic with multiple dependencies, spike advised',
  },
  {
    size: 'XXL',
    points: '13',
    time: 'Split required',
    desc: 'High ambiguity / high risk: must decompose into sub-stories',
  },
];

export function HandPanel({
  cards,
  deckId,
  customCards,
  myVote,
  revealed,
  countingDown,
  isSpectator,
  isHost,
  stats,
  myConfidence = 'high',
  onSetConfidence,
  myNote = '',
  onSetNote,
  onPick,
  onClear,
  onSetDeck,
}: {
  cards: string[];
  deckId: PokerDeckId;
  customCards: string[] | undefined;
  myVote: string | null;
  revealed: boolean;
  countingDown: boolean;
  isSpectator: boolean;
  isHost: boolean;
  stats: PokerStats | null;
  myConfidence?: VoteConfidence;
  onSetConfidence?: (confidence: VoteConfidence) => void;
  myNote?: string;
  onSetNote?: (note: string) => void;
  onPick: (face: string) => void;
  onClear: () => void;
  onSetDeck: (id: PokerDeckId, customCards?: string[]) => void;
}) {
  const t = usePokerStrings();
  const c = t.poker.complexity;
  const [showMatrix, setShowMatrix] = useState(false);
  const [noteOpen, setNoteOpen] = useState(Boolean(myNote));

  const target = revealed ? (stats?.suggested ?? stats?.mode[0] ?? null) : myVote;
  const band = target ? bandForFace(target, deckId) : null;
  const bandCopy = band ? c.bands[band] : null;
  const style = band ? COMPLEXITY_STYLE[band] : COMPLEXITY_STYLE.unknown;
  const headline = revealed
    ? target
      ? c.teamLanded(target)
      : t.poker.results
    : myVote
      ? c.youPicked(myVote)
      : t.poker.pickCard;

  if (isSpectator) {
    return (
      <section className="flex flex-col items-center gap-2 rounded-2xl border border-white/60 bg-white/75 p-3.5 text-center shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
        <span className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-500 shadow-theme-xs dark:bg-white/10 dark:text-slate-300">
          <EyeIcon className="size-4" />
        </span>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-ink">Spectator Mode</span>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.poker.spectatingHint}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white/60 bg-white/75 p-2.5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-950/50">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {revealed ? headline : t.poker.yourHand}
        </span>
        {!revealed && !myVote ? (
          <span className="text-[length:var(--fs-2xs)] font-semibold text-slate-400">
            {c.pickHint}
          </span>
        ) : null}
      </div>

      {/* Complexity readout — appears once a size is on the table. */}
      {target && bandCopy ? (
        <div
          className={cn(
            'mt-1.5 flex flex-col gap-1 rounded-xl border px-2.5 py-1.5 shadow-sm',
            style.callout,
          )}
        >
          <div className="flex items-center gap-2">
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', style.dot)} />
            <span className={cn('text-sm font-black', style.text)}>
              {target} · {bandCopy.label}
            </span>
          </div>
          <span className="text-xs font-medium leading-snug text-slate-500 dark:text-slate-400">
            {bandCopy.blurb}
          </span>
        </div>
      ) : null}

      {!revealed ? (
        <DisableInteraction
          disabled={countingDown}
          className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1"
        >
          {cards.map((face) => {
            const selected = myVote === face;
            const special = isSpecialCard(face);
            return (
              <button
                tabIndex={countingDown ? -1 : 0}
                key={face}
                type="button"
                aria-pressed={selected}
                disabled={countingDown}
                onClick={() => (selected ? onClear() : onPick(face))}
                className={cn(
                  'grid h-11 min-w-0 place-items-center rounded-xl border-2 font-mono text-sm font-black tabular-nums transition-all touch-manipulation active:scale-95 disabled:cursor-default motion-reduce:active:scale-100 motion-reduce:transition-none sm:text-base',
                  selected
                    ? '-translate-y-1.5 border-cyan-400 bg-gradient-to-b from-cyan-50 to-white text-cyan-700 shadow-theme-md dark:border-cyan-300 dark:from-cyan-500/25 dark:to-slate-950 dark:text-cyan-100'
                    : special
                      ? 'border-amber-300/60 bg-amber-50/85 text-amber-700 shadow-theme-xs hover:-translate-y-1 hover:shadow-theme-sm dark:border-amber-300/25 dark:bg-amber-300/10 dark:text-amber-100'
                      : 'border-white/70 bg-white/90 text-slate-700 shadow-theme-xs hover:-translate-y-1 hover:border-cyan-300 hover:text-cyan-700 hover:shadow-theme-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-300/40',
                )}
              >
                {face}
              </button>
            );
          })}
        </DisableInteraction>
      ) : null}

      {!revealed && myVote ? (
        <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-white/60 bg-white/60 p-2 dark:border-white/10 dark:bg-white/5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Confidence
            </span>
            <div className="flex items-center gap-1">
              {(['high', 'med', 'low'] as const).map((conf) => (
                <button
                  tabIndex={0}
                  key={conf}
                  type="button"
                  onClick={() => onSetConfidence?.(conf)}
                  className={cn(
                    'rounded-lg px-2 py-0.5 text-xs font-black capitalize transition',
                    myConfidence === conf
                      ? conf === 'high'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : conf === 'med'
                          ? 'bg-cyan-500 text-white shadow-sm'
                          : 'bg-amber-500 text-white shadow-sm'
                      : 'text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-white/10',
                  )}
                >
                  {conf}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="flex items-center justify-between text-[length:var(--fs-2xs)] font-bold text-slate-500 hover:text-cyan-700 dark:text-slate-400 dark:hover:text-cyan-300"
            >
              <span className="flex items-center gap-1">
                <MessageSquareIcon className="h-3 w-3" />
                {myNote
                  ? 'Reasoning added · shown on reveal'
                  : 'Reasoning (optional) · shown on reveal'}
              </span>
              {noteOpen ? (
                <ChevronUpIcon className="h-3 w-3" />
              ) : (
                <ChevronDownIcon className="h-3 w-3" />
              )}
            </button>
            {noteOpen ? (
              <input
                type="text"
                value={myNote}
                onChange={(e) => onSetNote?.(e.target.value.slice(0, 140))}
                aria-label="Reasoning for your vote"
                placeholder="e.g. edge cases, migration risk, schema update..."
                className="rounded-lg border border-white/60 bg-white/90 px-2 py-1 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {!revealed ? (
        <div className="mt-2 border-t border-white/50 pt-1.5 dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-slate-400">
              {t.poker.deck}
            </span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setShowMatrix((v) => !v)}
              className="inline-flex items-center gap-1 text-[length:var(--fs-2xs)] font-black text-cyan-700 hover:text-cyan-800 dark:text-cyan-300 dark:hover:text-cyan-200"
              title="T-Shirt to Story Points Reference Matrix"
            >
              <HelpCircleIcon className="h-3 w-3" />
              Sizing Matrix
            </button>
          </div>

          {showMatrix ? (
            <div className="mt-1.5 overflow-hidden rounded-xl border border-cyan-300/40 bg-white/95 p-2 shadow-lg dark:border-cyan-300/20 dark:bg-slate-950/95">
              <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1 dark:border-white/10">
                <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-cyan-800 dark:text-cyan-200">
                  T-Shirt ⇄ Points Guide
                </span>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setShowMatrix(false)}
                  aria-label="Close sizing matrix"
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-col gap-1 text-xs">
                {TSHIRT_MATRIX.map((row) => (
                  <div
                    key={row.size}
                    className="flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-0.5 text-[0.7rem] hover:bg-cyan-50/60 dark:hover:bg-cyan-950/30"
                  >
                    <span className="font-mono font-black text-cyan-700 dark:text-cyan-300">
                      {row.size} ({row.points} pt)
                    </span>
                    <span className="truncate text-slate-500 dark:text-slate-400" title={row.desc}>
                      {row.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {DECKS.map((id) => {
              const active = deckId === id;
              return (
                <button
                  tabIndex={!isHost ? -1 : 0}
                  key={id}
                  type="button"
                  disabled={!isHost}
                  aria-pressed={active}
                  onClick={() => onSetDeck(id)}
                  className={cn(
                    'rounded-lg border px-2 py-1 text-xs font-black transition disabled:cursor-default',
                    active
                      ? 'border-cyan-400/70 bg-cyan-50/85 text-cyan-800 dark:border-cyan-300/40 dark:bg-cyan-400/10 dark:text-cyan-100'
                      : 'border-white/60 bg-white/60 text-slate-600 hover:border-cyan-300/50 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10',
                    !isHost && !active && 'opacity-55',
                  )}
                >
                  {POKER_DECKS[id].label}
                </button>
              );
            })}
            <CustomDeckEditor
              active={deckId === 'custom'}
              customCards={customCards}
              disabled={!isHost}
              onApply={(faces) => onSetDeck('custom', faces)}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

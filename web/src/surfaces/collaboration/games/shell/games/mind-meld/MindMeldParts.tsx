import type { Peer } from '@linearbits/realtime';
import { Avatar } from '../../../design/components/Avatar';
import { RoundProgress } from '../../ui/gamesUi';
import { cn } from '@linearbits/shared/ui/cn';
import { EYEBROW, FROST_CARD, MATCH_TONE, TILE } from '../shared/chrome';
import {
  pluralityAgreement,
  pluralityChoice,
  roundSynced,
  type MeldChoice,
  type MeldState,
} from './logic';
import type { MeldPrompt } from './prompts';
import type { MindMeldStrings } from './strings';

export function Progress({
  state,
  total,
  isGroup,
  matchedCount,
  syncPercent,
  strings,
}: {
  state: MeldState;
  total: number;
  isGroup: boolean;
  matchedCount: number;
  syncPercent: number;
  strings: MindMeldStrings;
}) {
  const current = Math.min(state.round + 1, total);
  return (
    <RoundProgress
      current={current}
      total={total}
      badge={
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] font-black',
            MATCH_TONE,
          )}
        >
          {isGroup ? strings.syncPercentBadge(syncPercent) : strings.inSyncCount(matchedCount)}
        </span>
      }
    />
  );
}

/** The round's this-or-that question. */
export function PromptCard({ question, hint }: { question: string; hint: string }) {
  return (
    <div className="rounded-[1.35rem] border border-violet-300/35 bg-gradient-to-br from-violet-50/95 via-panel/78 to-cyan-50/75 p-4 text-center shadow-sm dark:border-violet-300/20 dark:from-violet-300/10 dark:to-cyan-300/10">
      <p className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.2em] text-violet-700 dark:text-violet-100">
        {question}
      </p>
      <p className="mt-1 text-base font-black tracking-tight text-ink">{hint}</p>
    </div>
  );
}

/** The two options as a spectator sees them: readable, not pickable. */
export function ReadOnlyOptions({ options }: { options: { choice: MeldChoice; label: string }[] }) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 opacity-90">
      {options.map((o) => (
        <div
          key={o.choice}
          className={cn(
            'flex min-h-16 select-none items-center justify-center rounded-2xl border p-3 text-center shadow-sm',
            TILE,
          )}
        >
          <span className="text-xs font-black leading-tight text-ink">{o.label}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Animated reveal of everyone's picks. In 2-player it highlights a match; in a
 * group it highlights whichever side landed on the plurality answer.
 */
export function RevealGrid({
  players,
  picks,
  prompt,
  isGroup,
  reduced,
  strings,
}: {
  players: Peer[];
  picks: (MeldChoice | null)[];
  prompt: MeldPrompt;
  isGroup: boolean;
  reduced: boolean;
  strings: MindMeldStrings;
}) {
  const agreement = pluralityAgreement(picks);
  const plurality = pluralityChoice(picks);
  const synced = roundSynced(picks, isGroup);

  return (
    <div className="flex flex-col gap-2">
      {reduced ? null : (
        <style>{`@keyframes meldReveal{from{opacity:0;transform:translateY(8px) scale(0.96)}to{opacity:1;transform:none}}`}</style>
      )}
      <div
        className={cn(
          'grid gap-2',
          players.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3',
        )}
      >
        {players.map((p, i) => {
          const pick = picks[i] ?? null;
          const highlight = isGroup ? pick !== null && pick === plurality : synced;
          return (
            <RevealCard
              key={p.id}
              player={p}
              pick={pick}
              prompt={prompt}
              highlight={highlight}
              reduced={reduced}
              delayMs={reduced ? 0 : i * 90}
            />
          );
        })}
      </div>
      <p
        role="status"
        className={cn(
          'rounded-2xl border px-3 py-2 text-center text-sm font-black shadow-sm',
          synced ? MATCH_TONE : cn(TILE, 'text-ink2'),
        )}
      >
        {isGroup
          ? strings.groupInSync(Math.round(agreement * 100))
          : synced
            ? strings.inSync
            : strings.offThisTime}
      </p>
    </div>
  );
}

function RevealCard({
  player,
  pick,
  prompt,
  highlight,
  reduced,
  delayMs,
}: {
  player: Peer;
  pick: MeldChoice | null;
  prompt: MeldPrompt;
  highlight: boolean;
  reduced: boolean;
  delayMs: number;
}) {
  const text = pick === null ? '—' : pick === 0 ? prompt.a : prompt.b;
  return (
    <div
      style={
        reduced ? undefined : { animation: `meldReveal 360ms both`, animationDelay: `${delayMs}ms` }
      }
      className={cn(
        'flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-3 text-center shadow-sm transition-colors motion-reduce:transition-none',
        highlight ? MATCH_TONE : cn(TILE, 'text-ink2'),
      )}
    >
      <Avatar seed={player.id} name={player.name} size={24} />
      <span className="w-full truncate text-xs font-black uppercase tracking-wide opacity-80">
        {player.name}
      </span>
      <span className="text-sm font-black leading-tight">{text}</span>
    </div>
  );
}

/** Running list of the prompts the group synced on. */
export function HistoryList({
  history,
  strings,
}: {
  history: { round: number; label: string }[];
  strings: MindMeldStrings;
}) {
  return (
    <section aria-label={strings.historyTitle} className={cn('rounded-[1.35rem] p-3', FROST_CARD)}>
      <p className={cn('mb-2', EYEBROW)}>{strings.historyTitle}</p>
      {history.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-edge2 bg-panel/45 px-3 py-4 text-center text-xs font-semibold text-ink3">
          {strings.historyEmpty}
        </p>
      ) : (
        <ul role="list" className="flex flex-col gap-0.5">
          {history.map((h) => (
            <li
              key={h.round}
              className={cn(
                'flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold text-ink2 shadow-sm',
                TILE,
              )}
            >
              <span
                aria-hidden="true"
                className="font-black text-emerald-600 dark:text-emerald-200"
              >
                ✓
              </span>
              <span className="min-w-0 truncate">{h.label}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

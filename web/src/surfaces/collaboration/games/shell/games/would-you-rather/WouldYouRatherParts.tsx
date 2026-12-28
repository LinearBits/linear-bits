import { useId, useRef, useState } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import { Avatar } from '../../../design/components/Avatar';
import { CountdownRing } from '../../ui/effects';
import { TouchButton, TurnBadge } from '../../ui/gamesUi';
import { cn } from '@linearbits/shared/ui/cn';
import { usePlayCue } from '../../../lib/utils/audio';
import { BRAND_INK, EYEBROW, FROST_CARD, MATCH_TONE, TAP_MOTION, TILE } from '../shared/chrome';
import { useReclaimFocus } from '../shared/a11y';
import { isMatch, type WyrChoice } from './logic';
import { CATEGORY_LABELS, type WyrCategory } from './prompts';
import type { WyrStrings } from './strings';

export function CategoryPicker({
  strings: s,
  isHost,
  onStart,
}: {
  strings: WyrStrings;
  isHost: boolean;
  onStart: (cats: WyrCategory[]) => void;
}) {
  const playCue = usePlayCue();
  const [selected, setSelected] = useState<Set<WyrCategory>>(new Set());
  const titleId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  useReclaimFocus(groupRef, isHost);

  const toggle = (cat: WyrCategory) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  if (!isHost) {
    return (
      <div
        role="status"
        className={cn(
          'flex flex-col items-center gap-3 rounded-[1.5rem] border py-8 text-center shadow-sm',
          TILE,
        )}
      >
        <span aria-hidden="true" className="animate-bounce text-3xl motion-reduce:animate-none">
          🎲
        </span>
        <p className="text-xs font-bold text-ink2">{s.hostChoosing}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-center">
        <h2 id={titleId} className="text-lg font-black text-ink">
          {s.chooseCategoriesTitle}
        </h2>
        <p className="mt-0.5 text-xs font-medium text-ink3">{s.chooseCategoriesHint}</p>
      </div>
      <div ref={groupRef} role="group" aria-labelledby={titleId} className="grid grid-cols-2 gap-2">
        {(Object.keys(CATEGORY_LABELS) as WyrCategory[]).map((cat) => {
          const { label, emoji } = CATEGORY_LABELS[cat];
          const on = selected.has(cat);
          return (
            <button
              tabIndex={0}
              key={cat}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(cat)}
              className={cn(
                focusRing,
                TAP_MOTION,
                'flex touch-manipulation flex-col items-center gap-1 rounded-2xl border p-3 text-center shadow-sm',
                on
                  ? 'border-pink-300/45 bg-pink-50/90 text-pink-800 shadow-[0_14px_34px_rgba(219,39,119,0.14)] hover:translate-y-0 dark:border-pink-300/20 dark:bg-pink-300/10 dark:text-pink-100'
                  : cn(TILE, 'text-ink hover:border-pink-300/35 hover:bg-panel2'),
              )}
            >
              <span aria-hidden="true" className="text-2xl">
                {emoji}
              </span>
              <span className="text-xs font-black">{label}</span>
            </button>
          );
        })}
      </div>
      <TouchButton
        variant="primary"
        size="md"
        className="w-full"
        onClick={() => {
          playCue('select');
          onStart(selected.size === 0 ? [] : [...selected]);
        }}
      >
        {selected.size === 0 ? s.allCategories : s.startGame}
      </TouchButton>
    </div>
  );
}

export function PickingPanel({
  strings: s,
  isSpectator,
  myPick,
  timerProgress,
  secondsLeft,
  peerName,
  answeredCount,
  total,
  prompt,
  onPick,
}: {
  strings: WyrStrings;
  isSpectator: boolean;
  myPick: WyrChoice | null;
  timerProgress: number;
  secondsLeft: number;
  peerName: string;
  answeredCount: number;
  total: number;
  prompt: { a: string; b: string };
  onPick: (choice: WyrChoice) => void;
}) {
  const picked = myPick !== null;
  const optionsRef = useRef<HTMLDivElement>(null);
  useReclaimFocus(optionsRef, !isSpectator && !picked, prompt.a);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-0.5">
        <CountdownRing
          progress={timerProgress}
          size={32}
          tone={secondsLeft <= 3 ? 'bad' : 'accent'}
          label={String(secondsLeft)}
        />
        <TurnBadge tone={isSpectator ? 'wait' : picked ? 'wait' : 'you'}>
          {isSpectator
            ? s.answered(answeredCount, total)
            : picked
              ? s.waitingFor(peerName)
              : s.pickOne}
        </TurnBadge>
      </div>

      {/* Two large tap targets stacked vertically — each echoes its option text */}
      <div ref={optionsRef} className="flex flex-col gap-2">
        {(['a', 'b'] as WyrChoice[]).map((choice) => (
          <OptionButton
            key={choice}
            choice={choice}
            text={choice === 'a' ? prompt.a : prompt.b}
            selected={myPick === choice}
            pickedTag={s.pickedTag}
            disabled={isSpectator || picked}
            onClick={() => onPick(choice)}
          />
        ))}
      </div>
    </div>
  );
}

function OptionButton({
  choice,
  text,
  selected,
  pickedTag,
  disabled,
  onClick,
}: {
  choice: WyrChoice;
  text: string;
  selected: boolean;
  pickedTag: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        focusRing,
        TAP_MOTION,
        'flex min-h-[3.75rem] w-full touch-manipulation items-start gap-3 rounded-2xl border px-3 py-3 text-start shadow-sm active:scale-[0.98] disabled:pointer-events-none',
        selected
          ? 'border-pink-300/45 bg-pink-50/90 shadow-[0_14px_34px_rgba(219,39,119,0.14)] dark:border-pink-300/20 dark:bg-pink-300/10'
          : cn(TILE, 'hover:border-pink-300/35 hover:bg-panel2'),
        disabled && !selected && 'opacity-50',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-black',
          selected
            ? 'border-pink-500 bg-pink-600 text-white shadow-sm'
            : 'border-edge2 bg-panel/70 text-ink3',
        )}
      >
        {choice.toUpperCase()}
      </span>
      <span
        className={cn(
          'flex-1 text-sm font-bold leading-snug',
          selected ? 'text-pink-800 dark:text-pink-100' : 'text-ink',
        )}
      >
        {text}
        {selected ? <span className="ms-2 text-xs opacity-70">{pickedTag}</span> : null}
      </span>
    </button>
  );
}

export function RevealPanel({
  strings: s,
  players,
  row,
  prompt,
  reduced,
}: {
  strings: WyrStrings;
  players: { id: string; name: string }[];
  row: Record<string, WyrChoice>;
  prompt: { a: string; b: string };
  reduced: boolean;
}) {
  const playerIds = players.map((p) => p.id);
  const matched = isMatch(row, playerIds);

  return (
    <div className="flex flex-col gap-2">
      <div
        role="status"
        className={cn(
          'rounded-2xl border px-2.5 py-2 text-center text-xs font-black transition-all motion-reduce:transition-none',
          matched ? MATCH_TONE : cn(TILE, 'text-ink2'),
        )}
      >
        {matched ? s.matched : s.noMatch}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {players.map((p, i) => {
          const pick = row[p.id] ?? null;
          const text = pick === null ? '—' : pick === 'a' ? prompt.a : prompt.b;
          const onWinSide = matched || pick !== null;
          return (
            <div
              key={p.id}
              style={
                reduced
                  ? undefined
                  : { animation: `wyrReveal 380ms both`, animationDelay: `${i * 100}ms` }
              }
              className={cn(
                'flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-2.5 text-center shadow-sm',
                matched
                  ? MATCH_TONE
                  : onWinSide
                    ? cn(TILE, 'text-ink2')
                    : 'border-edge bg-panel/45 text-ink3',
              )}
            >
              <Avatar seed={p.id} name={p.name} size={26} />
              <span className="w-full truncate text-xs font-black uppercase tracking-wide opacity-70">
                {p.name}
              </span>
              <span className="text-sm font-black leading-snug">
                {pick === null ? '—' : pick === 'a' ? s.optionA : s.optionB}
              </span>
              <span className="text-xs font-medium leading-snug opacity-80">{text}</span>
            </div>
          );
        })}
      </div>

      {reduced ? null : (
        <style>{`
          @keyframes wyrReveal {
            from { opacity: 0; transform: scale(0.9) translateY(12px); }
            to   { opacity: 1; transform: none; }
          }
        `}</style>
      )}
    </div>
  );
}

export function HeartMeter({
  matched,
  total,
  label,
}: {
  matched: number;
  total: number;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div aria-hidden="true" className="flex flex-wrap justify-center gap-0.5">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              'text-base transition-all motion-reduce:transition-none',
              i < matched ? 'opacity-100' : 'opacity-20',
            )}
          >
            💕
          </span>
        ))}
      </div>
      <p className="text-[length:var(--fs-2xs)] font-black uppercase tracking-wide tabular-nums text-ink3">
        {label}
      </p>
    </div>
  );
}

export function ScoreBoard({
  players,
  scores,
  title,
}: {
  players: { id: string; name: string }[];
  scores: Record<string, number>;
  title: string;
}) {
  const ranked = [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  return (
    <section aria-label={title} className={cn('rounded-[1.35rem] p-3', FROST_CARD)}>
      <p className={cn('mb-2', EYEBROW)}>{title}</p>
      <ol role="list" className="flex flex-col gap-1.5">
        {ranked.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2">
            <span className="w-4 text-center text-xs font-black tabular-nums text-ink3">
              {i + 1}
            </span>
            <Avatar seed={p.id} name={p.name} size={24} />
            <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{p.name}</span>
            <span className={cn('text-sm font-black tabular-nums', BRAND_INK)}>
              {scores[p.id] ?? 0}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

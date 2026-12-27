/**
 * Custom-deck chip + inline editor. Lets the facilitator define their own card
 * faces (space/comma separated) when none of the presets fit — the special
 * `?` / `☕` cards are appended automatically by the deck resolver.
 */
import { useEffect, useRef, useState } from 'react';
import { CheckIcon, Wand2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import { isImeComposing } from '@/lib/utils/keyboard';

/** Split free text into up to 15 clean, de-duplicated faces. */
function parseCustomFaces(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const f = raw.trim().slice(0, 6);
    if (f && !seen.has(f)) {
      seen.add(f);
      out.push(f);
    }
    if (out.length >= 15) break;
  }
  return out;
}

export function CustomDeckEditor({
  active,
  customCards,
  disabled,
  onApply,
}: {
  active: boolean;
  customCards: string[] | undefined;
  disabled: boolean;
  onApply: (faces: string[]) => void;
}) {
  const t = usePokerStrings();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setText((customCards ?? []).join(' '));
  }, [open, customCards]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const apply = () => {
    const faces = parseCustomFaces(text);
    if (faces.length) onApply(faces);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        disabled={disabled}
        aria-pressed={active}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-black transition disabled:cursor-default',
          active
            ? 'border-cyan-400/70 bg-cyan-50/85 text-cyan-800 dark:border-cyan-300/40 dark:bg-cyan-400/10 dark:text-cyan-100'
            : 'border-white/60 bg-white/60 text-slate-600 hover:border-cyan-300/50 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10',
          disabled && !active && 'opacity-55',
        )}
      >
        <Wand2Icon className="h-3.5 w-3.5" />
        {t.poker.deckCustom}
      </button>

      {open && !disabled ? (
        <div className="absolute bottom-[calc(100%+0.4rem)] start-0 z-40 w-64 rounded-2xl border border-white/60 bg-white/95 p-2.5 shadow-[0_18px_50px_rgba(15,23,42,0.25)] backdrop-blur-xl gn-fadein dark:border-white/10 dark:bg-slate-950/95">
          <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            {t.poker.customDeckTitle}
          </span>
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              value={text}
              autoFocus
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) apply();
                if (e.key === 'Escape') setOpen(false);
              }}
              aria-label={t.poker.customDeckTitle}
              placeholder={t.poker.customDeckPlaceholder}
              dir="ltr"
              className="min-h-9 min-w-0 flex-1 rounded-xl border border-white/60 bg-white/85 px-2.5 font-mono text-sm font-bold text-slate-900 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-300/25 dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <button
              tabIndex={0}
              type="button"
              onClick={apply}
              disabled={!parseCustomFaces(text).length}
              aria-label={t.poker.customDeckApply}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-600 text-white shadow-sm transition hover:bg-cyan-500 disabled:opacity-40"
            >
              <CheckIcon className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-[length:var(--fs-2xs)] font-medium leading-snug text-slate-400">
            {t.poker.customDeckHint}
          </p>
        </div>
      ) : null}
    </div>
  );
}

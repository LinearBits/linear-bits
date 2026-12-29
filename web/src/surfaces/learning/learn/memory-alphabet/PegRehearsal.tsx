import { useEffect, useState, type CSSProperties } from 'react';
import './memory-alphabet-card-stack.css';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { PegPlate } from './PegPlate';
import type { PegOption } from './pegs';
import './memory-alphabet-tools.css';

export function PegRehearsal({
  items,
  active = true,
  onRecallChange,
}: {
  items: readonly { symbol: string; option: PegOption }[];
  active?: boolean;
  onRecallChange?: (recall: boolean) => void;
}) {
  const { language } = useMemoryAlphabetLocale();
  const t = ALPHABET_TOOLS_TEXT[language];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pace, setPace] = useState(4);
  const [recall, setRecall] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  // A shorter list (a filter, a language switch) must not strand the deck
  // past its end, where nothing renders and no control can step back.
  if (items.length > 0 && index > items.length - 1) setIndex(items.length - 1);
  const item = items[Math.min(index, items.length - 1)];
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, []);
  useEffect(() => {
    if (!playing || !active) return;
    const timer = window.setTimeout(() => {
      if (index >= items.length - 1) {
        setPlaying(false);
        setFinished(true);
      } else {
        setIndex(index + 1);
        setRevealed(false);
      }
    }, pace * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, active, index, items.length, pace]);
  if (!item) return null;
  const move = (next: number) => {
    setPlaying(false);
    setIndex(next);
    setRevealed(false);
    setFinished(false);
  };
  return (
    <section className="peg-rehearsal" aria-label={t.rehearse}>
      <div className="peg-rehearsal-head">
        <h3>{t.rehearse}</h3>
        <span aria-live="polite">
          {t.position} {index + 1} {t.of} {items.length}
        </span>
      </div>
      <div className="peg-rehearsal-stage">
        <button
          type="button"
          aria-label={t.previous}
          tabIndex={0}
          {...keepFocusWhenDisabled(index === 0, () => move(index - 1))}
        >
          <ChevronLeftIcon aria-hidden />
        </button>
        <div className="peg-rehearsal-deck">
          {active
            ? items
                .slice(index + 1, index + 4)
                .map((behind, depth) => (
                  <div
                    key={index + 1 + depth}
                    className="peg-rehearsal-deck__back"
                    style={{ '--n': depth + 1 } as CSSProperties}
                    aria-hidden
                  >
                    <PegPlate option={behind.option} />
                  </div>
                ))
                .reverse()
            : null}
          <div
            key={index}
            className="peg-rehearsal-picture"
            role="img"
            aria-label={
              recall && !revealed
                ? `${t.position} ${index + 1}`
                : `${item.symbol}: ${item.option.name}`
            }
          >
            {active && <PegPlate option={item.option} />}
          </div>
        </div>
        <button
          type="button"
          aria-label={t.next}
          tabIndex={0}
          {...keepFocusWhenDisabled(index === items.length - 1, () => move(index + 1))}
        >
          <ChevronRightIcon aria-hidden />
        </button>
      </div>
      <div className="peg-rehearsal-answer" aria-live="polite">
        {!recall || revealed ? (
          <>
            <strong>{item.symbol}</strong>
            <span>{item.option.name}</span>
          </>
        ) : (
          <span>?</span>
        )}
        {recall && (
          <button tabIndex={0} type="button" onClick={() => setRevealed(!revealed)}>
            <EyeIcon size={16} aria-hidden />
            {revealed ? t.conceal : t.reveal}
          </button>
        )}
      </div>
      <div className="peg-tools-row">
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            if (finished) {
              setIndex(0);
              setRevealed(false);
              setFinished(false);
            }
            setPlaying(!playing);
          }}
        >
          {playing ? (
            <PauseIcon size={16} aria-hidden />
          ) : finished ? (
            <RotateCcwIcon size={16} aria-hidden />
          ) : (
            <PlayIcon size={16} aria-hidden />
          )}
          {playing ? t.pause : finished ? t.restart : t.play}
        </button>
        <label>
          {t.pace}
          <select value={pace} onChange={(event) => setPace(Number(event.target.value))}>
            {[2, 4, 6, 10].map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds}
              </option>
            ))}
          </select>
        </label>
        <label className="peg-tools-check">
          <input
            type="checkbox"
            checked={recall}
            onChange={(event) => {
              const next = event.target.checked;
              setRecall(next);
              setRevealed(false);
              onRecallChange?.(next);
            }}
          />
          {t.recall}
        </label>
      </div>
      {finished && (
        <p className="peg-tools-note" role="status">
          {t.finish}
        </p>
      )}
    </section>
  );
}

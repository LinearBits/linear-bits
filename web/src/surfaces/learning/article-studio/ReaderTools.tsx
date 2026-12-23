import { useEffect, useId, useRef, useState } from 'react';
import { CheckIcon, Share2Icon, TypeIcon } from 'lucide-react';
import { copyText } from '@/platform/clipboard';
import { PrefSwitch } from './PrefSwitch';
import { DEFAULT_READER_PREFS, type ReaderPrefs, type TextSize } from './readerHooks';
import { useFlash } from './viewerHooks';

const SIZE_NAMES: Readonly<Record<TextSize, string>> = { s: 'small', m: 'medium', l: 'large' };

export function TextSettings({
  prefs,
  onChange,
  recallMode,
}: {
  prefs: ReaderPrefs;
  onChange: (patch: Partial<ReaderPrefs>) => void;
  recallMode: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    ref.current
      ?.querySelector<HTMLButtonElement>('button[data-size][aria-pressed="true"]')
      ?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // The panel unmounts on close: focus inside it goes back to the Text button.
      if (ref.current?.contains(document.activeElement)) toggleRef.current?.focus();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div
      className="article-reader__settings"
      ref={ref}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <button
        tabIndex={0}
        ref={toggleRef}
        type="button"
        className="article-reader__tool"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <TypeIcon size={15} aria-hidden="true" />
        <span>Text</span>
      </button>
      {open ? (
        <div
          id={panelId}
          className="article-reader__settings-panel"
          role="group"
          aria-label="Reading settings"
        >
          <span className="article-studio__eyebrow">Size</span>
          <div className="article-reader__segmented" role="group" aria-label="Text size">
            {(['s', 'm', 'l'] as const).map((size) => (
              <button
                tabIndex={0}
                key={size}
                type="button"
                aria-pressed={prefs.size === size}
                onClick={() => onChange({ size })}
                data-size={size}
              >
                A<span className="sr-only"> {SIZE_NAMES[size]}</span>
              </button>
            ))}
          </div>
          <span className="article-studio__eyebrow">Typeface</span>
          <div className="article-reader__segmented" role="group" aria-label="Typeface">
            <button
              tabIndex={0}
              type="button"
              aria-pressed={prefs.face === 'serif'}
              onClick={() => onChange({ face: 'serif' })}
              className="article-reader__face-serif"
            >
              Serif
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-pressed={prefs.face === 'sans'}
              onClick={() => onChange({ face: 'sans' })}
            >
              Sans
            </button>
          </div>
          <span className="article-studio__eyebrow">Layout</span>
          <PrefSwitch
            checked={prefs.outline}
            onChange={(outline) => onChange({ outline })}
            label="Show the side outline"
            disabled={recallMode}
            hint={
              recallMode
                ? 'Recall mode hides the side rail.'
                : 'The outline, reading progress and the rest of the series.'
            }
          />
          <div className="article-reader__settings-actions">
            <button
              tabIndex={0}
              type="button"
              className="article-reader__tool"
              aria-label="Reset reading settings"
              onClick={() =>
                onChange(
                  recallMode
                    ? { size: DEFAULT_READER_PREFS.size, face: DEFAULT_READER_PREFS.face }
                    : DEFAULT_READER_PREFS,
                )
              }
            >
              Reset
            </button>
            <button
              tabIndex={0}
              type="button"
              className="article-reader__tool"
              onClick={() => {
                setOpen(false);
                toggleRef.current?.focus();
              }}
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ShareButton({ title, text }: { title: string; text: string }) {
  const [copied, flashCopied] = useFlash(1800);
  const share = () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    if (typeof navigator.share === 'function') {
      navigator.share({ title, text, url }).catch((error: { name?: string }) => {
        if (error?.name === 'AbortError') return;
        void copyText(url).then((ok) => {
          if (ok) flashCopied();
        });
      });
      return;
    }
    void copyText(url).then((ok) => {
      if (ok) flashCopied();
    });
  };
  return (
    <button tabIndex={0} type="button" className="article-reader__tool" onClick={share}>
      {copied ? (
        <CheckIcon size={15} aria-hidden="true" />
      ) : (
        <Share2Icon size={15} aria-hidden="true" />
      )}
      <span>{copied ? 'Link copied' : 'Share'}</span>
    </button>
  );
}

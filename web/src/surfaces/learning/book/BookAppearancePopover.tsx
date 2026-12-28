import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { cn } from '@/lib/utils/cn';
import {
  BOOK_THEMES,
  BOOK_TYPE_MAX,
  BOOK_TYPE_MIN,
  type BookTheme,
  useBookAppearancePrefs,
} from '@/store/user-prefs/bookAppearancePrefs';

const THEME_META: Record<BookTheme, { label: string; swatch: string; ink: string; ring: string }> =
  {
    white: {
      label: 'White',
      swatch: '#ffffff',
      ink: '#1a1a1a',
      ring: 'color-mix(in srgb, var(--ink) 35%, transparent)',
    },
    paper: {
      label: 'Sepia',
      swatch: '#f4e8c8',
      ink: '#3b2f1e',
      ring: 'color-mix(in srgb, #8a6a2f 55%, transparent)',
    },
    gray: {
      label: 'Gray',
      swatch: '#c8c8c8',
      ink: '#1f1f1f',
      ring: 'color-mix(in srgb, var(--ink) 40%, transparent)',
    },
    night: {
      label: 'Night',
      swatch: '#1c1c1e',
      ink: '#f2f2f7',
      ring: 'color-mix(in srgb, #8e8e93 55%, transparent)',
    },
  };

/**
 * Apple Books–style appearance control: theme swatches + type size stepper.
 * Opens as an anchored popover beside the desk Guide toggle.
 */
export function BookAppearancePopover({ className }: { className?: string }) {
  const [prefs, setPrefs] = useBookAppearancePrefs();
  const [open, setOpen] = useState(false);
  const themeButtonsRef = useRef<Partial<Record<BookTheme, HTMLButtonElement | null>>>({});
  const focusedForOpenRef = useRef(false);
  const close = useCallback(() => setOpen(false), []);
  const { anchorRef, panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 220,
    gap: 6,
  });

  const atMin = prefs.typeSize <= BOOK_TYPE_MIN;
  const atMax = prefs.typeSize >= BOOK_TYPE_MAX;

  useEffect(() => {
    if (!open) {
      if (focusedForOpenRef.current) anchorRef.current?.focus({ preventScroll: true });
      focusedForOpenRef.current = false;
      return;
    }
    if (!pos || focusedForOpenRef.current) return;
    focusedForOpenRef.current = true;
    const frame = window.requestAnimationFrame(() =>
      themeButtonsRef.current[prefs.theme]?.focus({ preventScroll: true }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [anchorRef, open, pos, prefs.theme]);

  const moveThemeFocus = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % BOOK_THEMES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + BOOK_THEMES.length) % BOOK_THEMES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = BOOK_THEMES.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    const nextTheme = BOOK_THEMES[nextIndex]!;
    setPrefs({ theme: nextTheme });
    themeButtonsRef.current[nextTheme]?.focus({ preventScroll: true });
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        className={cn(
          'problem-brief-guided__toggle nodrag problem-book-masthead__appearance shrink-0',
          open && 'problem-brief-guided__toggle--on',
          className,
        )}
        aria-label="Book appearance"
        aria-description="Color and text size"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <span className="problem-book-appearance__aa" aria-hidden>
          Aa
        </span>
      </button>

      {open &&
        pos &&
        panelStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Book appearance"
            style={panelStyle}
            className="problem-book-appearance-popover nodrag nowheel nopan fixed z-[200] overflow-y-auto overscroll-contain rounded-xl border border-edge bg-panel p-3 shadow-theme-xl"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <p className="problem-book-appearance-popover__label mb-2 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.08em] text-ink3">
              Themes
            </p>
            <div
              className="problem-book-appearance-popover__themes mb-3 grid grid-cols-4 gap-2"
              role="radiogroup"
              aria-label="Book theme"
            >
              {BOOK_THEMES.map((theme, index) => {
                const meta = THEME_META[theme];
                const selected = prefs.theme === theme;
                return (
                  <button
                    key={theme}
                    ref={(node) => {
                      themeButtonsRef.current[theme] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={meta.label}
                    title={meta.label}
                    tabIndex={selected ? 0 : -1}
                    className={cn(
                      'problem-book-appearance-popover__swatch relative mx-auto flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel',
                      selected
                        ? 'problem-book-appearance-popover__swatch--on scale-[1.06] shadow-[0_0_0_2px_var(--panel),0_0_0_4px_var(--accent)] ring-2 ring-accent ring-offset-2 ring-offset-panel'
                        : 'border-edge shadow-theme-xs hover:scale-105',
                    )}
                    style={{
                      background: meta.swatch,
                      color: meta.ink,
                      borderColor: selected ? 'transparent' : meta.ring,
                    }}
                    onClick={() => setPrefs({ theme })}
                    onKeyDown={(event) => moveThemeFocus(event, index)}
                  >
                    <span className="text-[0.7rem] font-semibold leading-none" aria-hidden>
                      Aa
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="problem-book-appearance-popover__label mb-2 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.08em] text-ink3">
              Text size
            </p>
            <div className="problem-book-appearance-popover__type flex items-center gap-2">
              <button
                tabIndex={atMin ? -1 : 0}
                type="button"
                className="problem-book-appearance-popover__type-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-edge bg-panel2 text-ink2 shadow-theme-xs transition-all active:scale-90 hover:bg-panel2 hover:text-ink disabled:opacity-35"
                aria-label="Decrease text size"
                disabled={atMin}
                onClick={() =>
                  setPrefs({
                    typeSize: Math.max(BOOK_TYPE_MIN, Math.min(BOOK_TYPE_MAX, prefs.typeSize - 1)),
                  })
                }
              >
                <span className="text-[0.7rem] font-semibold" aria-hidden>
                  A
                </span>
              </button>
              <div
                className="problem-book-appearance-popover__type-track relative h-1.5 min-w-0 flex-1 rounded-full bg-edge"
                role="meter"
                aria-label="Text size"
                aria-valuemin={BOOK_TYPE_MIN}
                aria-valuemax={BOOK_TYPE_MAX}
                aria-valuenow={prefs.typeSize}
              >
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-accent"
                  style={{
                    width: `${(prefs.typeSize / BOOK_TYPE_MAX) * 100}%`,
                  }}
                />
              </div>
              <button
                tabIndex={atMax ? -1 : 0}
                type="button"
                className="problem-book-appearance-popover__type-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-edge bg-panel2 text-ink shadow-theme-xs transition-all active:scale-90 hover:bg-panel2 disabled:opacity-35"
                aria-label="Increase text size"
                disabled={atMax}
                onClick={() =>
                  setPrefs({
                    typeSize: Math.max(BOOK_TYPE_MIN, Math.min(BOOK_TYPE_MAX, prefs.typeSize + 1)),
                  })
                }
              >
                <span className="text-[1rem] font-semibold leading-none" aria-hidden>
                  A
                </span>
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

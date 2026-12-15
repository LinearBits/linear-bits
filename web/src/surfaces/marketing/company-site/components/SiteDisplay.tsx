import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Palette } from 'lucide-react';

const STORAGE_KEY = 'linearbits.company-site.display.v1';

export interface SiteDisplay {
  readonly motion: boolean;
  readonly setMotion: (on: boolean) => void;
  readonly art: boolean;
  readonly setArt: (on: boolean) => void;
}

interface Stored {
  motion: boolean;
  art: boolean;
}

const DEFAULTS: Stored = { motion: true, art: true };

/** Reads the saved choices, falling back to both on for missing or malformed data. */
export function readSiteDisplay(raw: string | null): Stored {
  if (!raw) return DEFAULTS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULTS;
    const { motion, art } = parsed as Partial<Record<keyof Stored, unknown>>;
    return {
      motion: typeof motion === 'boolean' ? motion : true,
      art: typeof art === 'boolean' ? art : true,
    };
  } catch {
    return DEFAULTS;
  }
}

function load(): Stored {
  try {
    return readSiteDisplay(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULTS;
  }
}

const SiteDisplayContext = createContext<SiteDisplay | null>(null);

/** Holds the viewer's ambient-motion and background-art choices, kept across visits. */
export function SiteDisplayProvider({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<Stored>(load);
  const update = useCallback((patch: Partial<Stored>) => {
    setState((current) => {
      const next = { ...current, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private mode or a full quota: the choice still applies for this visit.
      }
      return next;
    });
  }, []);
  const value = useMemo<SiteDisplay>(
    () => ({
      motion: state.motion,
      art: state.art,
      setMotion: (motion) => update({ motion }),
      setArt: (art) => update({ art }),
    }),
    [state, update],
  );
  return <SiteDisplayContext.Provider value={value}>{children}</SiteDisplayContext.Provider>;
}

export function useSiteDisplay(): SiteDisplay {
  const value = useContext(SiteDisplayContext);
  if (!value) throw new Error('useSiteDisplay needs a SiteDisplayProvider');
  return value;
}

/** The `data-*` hooks the site's stylesheet reads to still motion and hide background art. */
export function siteDisplayAttrs(display: Pick<SiteDisplay, 'motion' | 'art'>) {
  return {
    'data-motion': display.motion ? 'on' : 'still',
    'data-art': display.art ? 'on' : 'off',
  } as const;
}

function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  readonly checked: boolean;
  readonly onChange: (on: boolean) => void;
  readonly label: string;
  readonly hint: string;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={hintId}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-start transition-colors hover:bg-accent/5 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-edge p-0.5 transition-colors ${checked ? 'bg-accent' : 'bg-bg/40'}`}
      >
        <span
          className={`size-3.5 rounded-full bg-white transition-transform motion-reduce:transition-none ${checked ? 'translate-x-4 rtl:-translate-x-4' : ''}`}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span id={hintId} className="mt-0.5 block text-xs text-ink3">
          {hint}
        </span>
      </span>
    </button>
  );
}

/** A header popover with the site's own display switches. */
export function SiteDisplayMenu() {
  const display = useContext(SiteDisplayContext);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!display) return null;
  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Site display"
        aria-expanded={open}
        aria-controls={panelId}
        title="Site display"
        onClick={() => setOpen((v) => !v)}
        className="company-masthead__control"
      >
        <Palette className="size-[1.125rem]" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Site display"
          className="glass fixed end-3 top-16 z-50 flex w-[min(18rem,calc(100vw-1.5rem))] flex-col gap-1 rounded-card p-2 sm:absolute sm:end-0 sm:top-full sm:mt-2"
        >
          <Switch
            checked={display.motion}
            onChange={display.setMotion}
            label="Ambient motion"
            hint="Floating glows, marching lines, and sections that fade in as you scroll."
          />
          <Switch
            checked={display.art}
            onChange={display.setArt}
            label="Background art"
            hint="Soft glows and the blueprint grid behind sections."
          />
        </div>
      )}
    </div>
  );
}

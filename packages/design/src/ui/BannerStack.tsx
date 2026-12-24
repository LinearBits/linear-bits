import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { XIcon } from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cx } from './cx';
import { focusRing } from './typography';

export interface StackedBanner {
  readonly id: string;
  readonly content: ReactNode;
  readonly isDismissed?: boolean | undefined;
  readonly priority?: number | undefined;
  readonly onDismiss?: (() => void) | undefined;
}

interface BannerStackContextValue {
  readonly banners: readonly StackedBanner[];
  readonly addBanner: (banner: StackedBanner) => void;
  readonly dismissBanner: (id: string) => void;
}

const BannerStackContext = createContext<BannerStackContextValue | null>(null);

export function BannerStackProvider({ children }: { readonly children: ReactNode }) {
  const [banners, setBanners] = useState<readonly StackedBanner[]>([]);
  const bannersRef = useRef(banners);
  bannersRef.current = banners;
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const addBanner = useCallback((banner: StackedBanner) => {
    setBanners((prev) => {
      const idx = prev.findIndex((item) => item.id === banner.id);
      if (idx !== -1) {
        if (!prev[idx]!.isDismissed) return prev;
        const next = [...prev];
        next[idx] = { ...banner, isDismissed: false };
        return next.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
      }
      return [...prev, { ...banner, isDismissed: false }].sort(
        (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
      );
    });
  }, []);

  const dismissBanner = useCallback((id: string) => {
    // Side effects stay out of the state updater: React may run updaters twice (StrictMode).
    const target = bannersRef.current.find((item) => item.id === id);
    if (!target || target.isDismissed) return;
    target.onDismiss?.();
    setBanners((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isDismissed: true } : item)),
    );
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      setBanners((prev) => prev.filter((item) => item.id !== id || !item.isDismissed));
    }, 250);
    timersRef.current.add(timer);
  }, []);

  const value = useMemo(
    () => ({ banners, addBanner, dismissBanner }),
    [banners, addBanner, dismissBanner],
  );

  return <BannerStackContext.Provider value={value}>{children}</BannerStackContext.Provider>;
}

export function useBannerStack(): BannerStackContextValue {
  const ctx = useContext(BannerStackContext);
  if (!ctx) throw new Error('useBannerStack must be used within BannerStackProvider');
  return ctx;
}

export function BannerStackCard({
  title,
  description,
  icon,
  actions,
  onDismiss,
  className,
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly icon?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly onDismiss?: (() => void) | undefined;
  readonly className?: string | undefined;
}) {
  return (
    <div
      className={cx(
        'relative flex flex-col gap-2 rounded-[calc(var(--radius)+2px)] border border-border-overlay bg-overlay p-3.5 text-ink shadow-theme-lg',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        {icon && <span className="mt-0.5 shrink-0 text-ink2">{icon}</span>}
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className={cx(chromeText.xs, 'font-medium text-ink')}>{title}</p>
          {description && <p className={cx(chromeText.tight, 'text-ink3')}>{description}</p>}
        </div>
        {onDismiss && (
          <button
            tabIndex={0}
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className={cx(
              focusRing,
              'inline-flex size-6 shrink-0 items-center justify-center rounded text-ink3 hover:bg-surface-200 hover:text-ink',
            )}
          >
            <XIcon aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * BannerStack — priority-ordered peeking notification/system-banner deck fixed
 * to the bottom-end corner that expands on hover or keyboard focus.
 *
 * Adapted from Supabase Studio
 * `apps/studio/components/ui/BannerStack/BannerStack.tsx` &
 * `BannerStackProvider.tsx` (Apache-2.0).
 */
export function BannerStack({ className }: { readonly className?: string | undefined }) {
  const { banners } = useBannerStack();
  const [expanded, setExpanded] = useState(false);

  const active = banners.filter((banner) => !banner.isDismissed);
  if (active.length === 0) return null;

  const [front, ...rest] = active;
  const peekDepths = Array.from(
    { length: Math.min(rest.length, 2) },
    (_, i) => Math.min(rest.length, 2) - i,
  );

  return (
    <section
      aria-label="Workspace notices"
      data-print="hide"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setExpanded(false);
        }
      }}
      className={cx(
        'fixed end-4 bottom-4 z-[var(--z-overlay,80)] flex w-72 max-w-[calc(100vw-2rem)] flex-col-reverse items-stretch gap-2',
        className,
      )}
    >
      <div className="relative">
        {!expanded &&
          peekDepths.map((depth) => (
            <div
              key={depth}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[calc(var(--radius)+2px)] border border-border-default bg-surface-75 shadow-theme-sm transition-transform duration-200 motion-reduce:transition-none"
              style={{
                transform: `translateY(${-depth * 7}px) scaleX(${1 - depth * 0.05})`,
                transformOrigin: 'center top',
              }}
            />
          ))}
        <div className="relative z-10">{front!.content}</div>
      </div>

      {expanded &&
        rest.map((banner) => (
          <div key={banner.id} className="w-full">
            {banner.content}
          </div>
        ))}
    </section>
  );
}

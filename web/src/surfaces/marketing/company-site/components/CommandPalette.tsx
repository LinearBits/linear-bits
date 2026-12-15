import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CornerDownLeft, Hash, Search, Sparkles } from 'lucide-react';
import { useProductApps } from '@/platform/config/useProductApps';
import { AppGlyph } from '@/lib/products/AppGlyph';
import { Icon } from '@/surfaces/marketing/company-site/components/Icon';
import { cn } from '@/lib/utils/cn';
import type { IconKey } from '@/surfaces/marketing/company-site/data/company';
import { OPEN_PALETTE_EVENT } from '@/surfaces/marketing/company-site/lib/commandPalette';
import { newTabProps, useSurfaceHref } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';
import { useCompanyOverview } from '@/surfaces/marketing/company-site/shell/CompanyOverviewProvider';
import { companyScrollRoot } from '@/surfaces/marketing/company-site/lib/scrollRoot';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';

type CommandKind = 'action' | 'product' | 'app' | 'section';

interface Command {
  id: string;
  label: string;
  hint: string;
  kind: CommandKind;
  href: string;
  icon?: IconKey;
  /** App tile glyph id, for app commands. */
  glyph?: string;
  /** External/app deep-link vs. in-page anchor. */
  external?: boolean;
  /** Disabled item (e.g. coming soon) should announce without navigating. */
  disabled?: boolean;
}

const KIND_LABEL: Record<CommandKind, string> = {
  action: 'Actions',
  product: 'Products',
  app: 'Apps',
  section: 'Jump to',
};

const SECTIONS: { id: string; label: string; hint: string }[] = [
  { id: 'products', label: 'Products', hint: 'Interview prep and job search' },
  { id: 'erp-product', label: 'Business software', hint: 'Explore Linear ERP modules' },
  { id: 'how', label: 'How it works', hint: 'Choose a role and practice for interviews' },
  { id: 'pricing', label: 'Pricing', hint: 'View available plans' },
  { id: 'faq', label: 'FAQ', hint: 'Common questions' },
  { id: 'contact', label: 'Contact', hint: 'Ask a question' },
];

export function CommandPalette() {
  const { services } = useCompanyOverview();
  const availableApps = useProductApps();
  const { signedIn, appUrl } = useSession();
  const hrefFor = useSurfaceHref();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const skipRestoreFocusRef = useRef(false);
  const baseId = useId();

  const commands = useMemo<Command[]>(() => {
    const actions: Command[] = [
      {
        id: 'act-app',
        label: signedIn ? 'Open My Learning' : 'Start practicing for free',
        hint: signedIn
          ? 'Continue practicing in LinearBits Learn'
          : 'Try LinearBits Learn without an account',
        kind: 'action',
        href: appUrl('/learn'),
        icon: 'bolt',
        external: true,
      },
      {
        id: 'act-contact',
        label: 'Contact us',
        hint: 'Partnerships, press, or feedback',
        kind: 'action',
        href: '#contact',
        icon: 'compass',
      },
    ];
    const soonLayers = new Set(services.filter((s) => s.status === 'soon').map((s) => s.layer));
    const products: Command[] = services.map((s) => {
      const comingSoon = s.status === 'soon';
      const href = comingSoon ? '' : hrefFor(s);
      return {
        id: `product-${s.id}`,
        label: s.name,
        hint: comingSoon ? 'Coming soon' : s.tagline,
        kind: 'product' as const,
        href,
        icon: s.icon,
        external: !comingSoon && !href.startsWith('#'),
        disabled: comingSoon,
      };
    });
    const apps: Command[] = availableApps.map((a) => {
      const comingSoon = soonLayers.has(a.layer);
      const owner = services.find((s) => s.layer === a.layer);
      const href = comingSoon ? '' : hrefFor(a);
      return {
        id: `app-${a.id}`,
        label: a.name,
        hint: comingSoon ? `${owner?.name ?? ''} · Coming soon` : (owner?.name ?? ''),
        kind: 'app' as const,
        href,
        glyph: a.id,
        external: !comingSoon && !href.startsWith('#'),
        disabled: comingSoon,
      };
    });
    const sections: Command[] = SECTIONS.map((sec) => ({
      id: `sec-${sec.id}`,
      label: sec.label,
      hint: sec.hint,
      kind: 'section',
      href: `#${sec.id}`,
    }));
    return [...actions, ...products, ...apps, ...sections];
  }, [services, signedIn, appUrl, hrefFor, availableApps]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q),
    );
  }, [commands, query]);

  const close = useCallback(() => setOpen(false), []);

  const run = useCallback(
    (cmd: Command | undefined) => {
      if (!cmd || cmd.disabled) return;
      const isHash = cmd.href.startsWith('#') && cmd.href.length > 1;
      if (isHash) skipRestoreFocusRef.current = true;
      close();
      if (!isHash) {
        if (!cmd.href || cmd.href === '#') return;
        // Same rule as every link on the page: only other origins get a new tab.
        if ('target' in newTabProps(cmd.href)) {
          window.open(cmd.href, '_blank', 'noopener,noreferrer');
        } else {
          window.location.assign(cmd.href);
        }
        return;
      }
      // In-page anchor: update the hash so it's shareable, then smooth-scroll.
      const id = cmd.href.slice(1);
      const el = document.getElementById(id);
      if (el) {
        history.replaceState(null, '', cmd.href);
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.location.hash = cmd.href;
      }
    },
    [close],
  );

  // Open via ⌘K / Ctrl+K (and the header button's custom event).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        // Capture phase + preventDefault keeps the app's global search shut.
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  // On open: reset state, lock scroll, focus input; restore focus on close.
  useEffect(() => {
    if (!open) return;
    skipRestoreFocusRef.current = false;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActive(0);
    const scrollRoot = companyScrollRoot();
    const prevOverflow = scrollRoot.style.overflowY;
    scrollRoot.style.overflowY = 'hidden';
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      scrollRoot.style.overflowY = prevOverflow;
      cancelAnimationFrame(raf);
      if (!skipRestoreFocusRef.current) restoreFocusRef.current?.focus?.();
    };
  }, [open]);

  // Keep the active option in range as results shrink, and scroll it into view.
  useEffect(() => {
    setActive((a) => Math.min(a, Math.max(0, results.length - 1)));
  }, [results.length]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (results.length ? (a + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (results.length ? (a - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === 'Tab') {
      // Focus trap: keep Tab / Shift+Tab within the dialog so keyboard and
      // screen-reader users can't land on the page behind the modal overlay.
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target = tabWrapTarget(listFocusables(dialog), document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
  };

  const listboxId = `${baseId}-listbox`;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <button
        type="button"
        aria-label="Close command palette"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 cursor-default bg-bg/70 backdrop-blur-sm"
      />

      <div
        ref={dialogRef}
        className="glass-opaque relative w-full max-w-xl overflow-hidden rounded-panel shadow-glass"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-edge px-4">
          <Search className="h-5 w-5 shrink-0 text-ink3" aria-hidden="true" />
          <input
            ref={inputRef}
            id="company-command-search"
            name="command-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={results[active] ? `${baseId}-opt-${active}` : undefined}
            aria-autocomplete="list"
            placeholder="Search products, apps, sections…"
            className="w-full bg-transparent py-4 text-base text-ink placeholder:text-ink3 outline-none"
          />
          <kbd className="hidden shrink-0 rounded-md border border-edge bg-bg/40 px-1.5 py-0.5 font-brand text-co-2xs text-ink3 sm:block">
            Esc
          </kbd>
        </div>

        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Results"
          className="max-h-[52vh] overflow-y-auto p-2"
        >
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-ink3">
              No matches for “{query.trim()}”.
            </li>
          ) : (
            results.map((cmd, i) => {
              const showHeader = i === 0 || results[i - 1]?.kind !== cmd.kind;
              return (
                <li key={cmd.id} role="presentation">
                  {showHeader && (
                    <p className="px-3 pb-1 pt-3 font-brand text-co-2xs uppercase tracking-widest text-ink3">
                      {KIND_LABEL[cmd.kind]}
                    </p>
                  )}
                  <div
                    id={`${baseId}-opt-${i}`}
                    data-idx={i}
                    role="option"
                    aria-selected={active === i}
                    aria-disabled={cmd.disabled || undefined}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => run(cmd)}
                    className={cn(
                      'flex items-center gap-3 rounded-card px-3 py-2.5 transition-colors',
                      cmd.disabled ? 'cursor-default opacity-60' : 'cursor-pointer',
                      active === i ? 'bg-accent/12' : 'hover:bg-accent/8',
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-edge',
                        cmd.glyph
                          ? 'bg-white'
                          : active === i
                            ? 'bg-accent/15 text-accent'
                            : 'bg-bg/40 text-ink2',
                      )}
                    >
                      {cmd.glyph ? (
                        <AppGlyph id={cmd.glyph} className="h-5 w-5" />
                      ) : cmd.icon ? (
                        <Icon name={cmd.icon} className="h-4 w-4" />
                      ) : cmd.kind === 'section' ? (
                        <Hash className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {cmd.label}
                      </span>
                      <span className="block truncate text-xs text-ink3">{cmd.hint}</span>
                    </span>
                    {cmd.external ? (
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink3" aria-hidden="true" />
                    ) : active === i ? (
                      <CornerDownLeft className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    ) : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5 text-co-2xs text-ink3">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-edge bg-bg/40 px-1.5 py-0.5 font-brand">↑</kbd>
            <kbd className="rounded border border-edge bg-bg/40 px-1.5 py-0.5 font-brand">↓</kbd>
            to navigate
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-edge bg-bg/40 px-1.5 py-0.5 font-brand">↵</kbd>
            to open
          </span>
        </div>
      </div>
    </div>
  );
}

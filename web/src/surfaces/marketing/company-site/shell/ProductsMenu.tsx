import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowUpRight, ChevronDown, Layers3 } from 'lucide-react';
import { useProductApps } from '@/platform/config/useProductApps';
import { AppGlyph } from '@/lib/products/AppGlyph';
import { Icon } from '@/surfaces/marketing/company-site/components/Icon';
import { cn } from '@/lib/utils/cn';
import { layerStacks } from '@/surfaces/marketing/company-site/data/company';
import { useSurfaceHref, newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useCompanyOverview } from './CompanyOverviewProvider';

export function ProductsMenu({
  active,
  resizeFocusRef,
}: {
  active: boolean;
  resizeFocusRef: RefObject<HTMLElement | null>;
}) {
  const hrefFor = useSurfaceHref();
  const { services } = useCompanyOverview();
  const availableApps = useProductApps();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const stacks = useMemo(() => layerStacks(services, availableApps), [services, availableApps]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = () => {
      if (desktop.matches) return;
      setOpen(false);
      resizeFocusRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', dismiss);
    desktop.addEventListener?.('change', onResize);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      desktop.removeEventListener?.('change', onResize);
    };
  }, [open, resizeFocusRef]);

  return (
    <div
      ref={wrapRef}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        data-current={active || undefined}
        onClick={() => setOpen((current) => !current)}
        className="company-masthead__link"
      >
        <Layers3 className="company-masthead__glyph" aria-hidden="true" />
        Products
        <ChevronDown
          className={cn(
            'size-3.5 transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      <div
        id={panelId}
        inert={!open}
        data-open={open}
        className="company-products-panel fixed left-1/2 top-16 z-50 w-[min(53rem,94vw)] -translate-x-1/2"
      >
        <nav
          aria-label="Products"
          className="glass-opaque max-h-[calc(100dvh-5rem)] overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-panel p-4 shadow-glass"
        >
          <div className="grid gap-3 lg:grid-cols-3">
            {stacks.map(({ layer, product, apps }) => {
              const soon = product.status === 'soon';
              const productHref = hrefFor(product);
              const productHead = (
                <>
                  <span className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-edge bg-accent/10 text-accent">
                      <Icon name={product.icon} className="h-5 w-5" />
                    </span>
                    <span className="font-semibold text-ink">{product.name}</span>
                  </span>
                  <span className="text-xs leading-relaxed text-ink2">{product.tagline}</span>
                </>
              );
              return (
                <div key={layer.id} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow">{layer.label}</p>
                    {soon && (
                      <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-co-2xs font-semibold uppercase tracking-wide text-gold">
                        Coming soon
                      </span>
                    )}
                  </div>
                  {soon ? (
                    <div className="flex flex-col gap-2 rounded-card border border-edge bg-bg3 p-4">
                      {productHead}
                    </div>
                  ) : (
                    <a
                      href={productHref}
                      {...newTabProps(productHref)}
                      onClick={() => setOpen(false)}
                      className="flex flex-col gap-2 rounded-card border border-edge bg-bg3 p-4 transition-colors hover:border-edgeStrong"
                    >
                      {productHead}
                    </a>
                  )}
                  <ul className="space-y-0.5">
                    {apps.map((app) => {
                      const row = (
                        <>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white shadow-sm">
                            <AppGlyph id={app.id} className="h-5 w-5" />
                          </span>
                          <span className="text-sm font-medium text-ink">{app.name}</span>
                        </>
                      );
                      const href = hrefFor(app);
                      return (
                        <li key={app.id}>
                          {soon ? (
                            <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-75">
                              {row}
                            </div>
                          ) : (
                            <a
                              href={href}
                              {...newTabProps(href)}
                              onClick={() => setOpen(false)}
                              className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent/10"
                            >
                              {row}
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex justify-end border-t border-edge pt-3">
            <a
              href="#products"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink transition-colors hover:text-accent"
            >
              See all products
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </nav>
      </div>
    </div>
  );
}

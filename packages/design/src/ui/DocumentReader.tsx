import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpIcon, ListIcon } from 'lucide-react';
import { cn } from './cn';

export interface DocumentSection {
  readonly id: string;
  readonly title: string;
  readonly content: ReactNode;
}

export function DocumentReader({
  title,
  metadata,
  introduction,
  sections,
}: {
  readonly title: string;
  readonly metadata?: ReactNode;
  readonly introduction?: ReactNode;
  readonly sections: readonly DocumentSection[];
}) {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState('');
  const showOutline = sections.length > 1;

  useEffect(() => {
    const article = root.current;
    if (!article || !showOutline) return;
    const targets = [...article.querySelectorAll<HTMLElement>('h2[data-doc-heading]')];
    const moveToHash = () => {
      const target = targets.find((el) => '#' + encodeURIComponent(el.id) === window.location.hash);
      if (!target) return;
      target.scrollIntoView({ block: 'start' });
      target.focus({ preventScroll: true });
      setActive(target.id);
    };
    let frame = 0;
    const track = () => {
      frame = 0;
      let current = '';
      for (const heading of targets) {
        const { top, bottom } = heading.getBoundingClientRect();
        if (heading === document.activeElement && top >= 0 && bottom <= window.innerHeight) {
          current = heading.id;
          break;
        }
        if (top <= Math.max(110, window.innerHeight * 0.24)) current = heading.id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(track);
    };
    const onResize = () => {
      const focused = targets.find((heading) => heading === document.activeElement);
      focused?.scrollIntoView({ block: 'start' });
      schedule();
    };
    moveToHash();
    schedule();
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('hashchange', moveToHash);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', moveToHash);
    };
  }, [showOutline, title, sections.length]);

  return (
    <article
      ref={root}
      className={cn(
        'mx-auto min-w-0 pb-12 wrap-anywhere text-ink',
        showOutline ? 'max-w-5xl' : 'max-w-3xl',
      )}
    >
      <header className="border-b border-edge pb-5">
        <h1
          tabIndex={-1}
          id="document-start"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight focus:outline-none sm:text-3xl"
        >
          {title}
        </h1>
        {metadata && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink2">{metadata}</div>
        )}
      </header>
      <div
        className={cn(
          'grid min-w-0 gap-5 pt-5 lg:gap-10',
          showOutline && 'lg:grid-cols-[minmax(0,1fr)_15rem]',
        )}
      >
        {showOutline && (
          <nav
            aria-label="On this page"
            data-print="hide"
            className="sticky top-[var(--document-header,0px)] z-10 min-w-0 self-start bg-bg py-2 lg:top-[calc(var(--document-header,0px)+1.5rem)] lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto lg:border-s lg:border-edge lg:bg-transparent lg:py-0 lg:ps-4 print:hidden"
          >
            <label className="flex items-center gap-2 rounded-md border border-edge bg-panel ps-2 text-sm font-medium lg:hidden">
              <ListIcon aria-hidden="true" className="size-4 shrink-0 text-ink2" />
              <span className="sr-only">Jump to section</span>
              <select
                id="document-jump-section"
                name="section"
                className="min-h-11 min-w-0 flex-1 truncate rounded-md bg-panel px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent"
                value={active}
                onChange={(event) => {
                  const id = event.target.value;
                  if (!id) return;
                  const hash = '#' + encodeURIComponent(id);
                  if (window.location.hash !== hash) window.location.hash = hash;
                  else {
                    const target = document.getElementById(id);
                    target?.scrollIntoView({ block: 'start' });
                    target?.focus({ preventScroll: true });
                    setActive(id);
                  }
                }}
              >
                <option value="" disabled>
                  On this page
                </option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="hidden lg:block">
              <p className="mb-2 text-sm font-semibold">On this page</p>
              <ol className="space-y-0.5">
                {sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={'#' + encodeURIComponent(section.id)}
                      aria-current={active === section.id ? 'location' : undefined}
                      className="block rounded-md px-2 py-1.5 text-sm leading-snug text-ink2 transition-colors hover:bg-surface-200/65 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-[current=location]:bg-surface-200 aria-[current=location]:font-medium aria-[current=location]:text-ink"
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>
        )}
        <div className="min-w-0 space-y-7 text-sm leading-7 text-ink2 lg:col-start-1 lg:row-start-1 sm:text-base">
          {introduction}
          {sections.map((section) => (
            <section key={section.id} aria-labelledby={section.id} className="space-y-2">
              <h2
                id={section.id}
                data-doc-heading=""
                tabIndex={-1}
                className="scroll-mt-[calc(var(--document-header,0px)+5rem)] text-lg font-semibold tracking-tight text-ink focus:outline-none sm:text-xl"
              >
                {section.title}
              </h2>
              {section.content}
            </section>
          ))}
          {showOutline && (
            <a
              href="#document-start"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md text-sm font-medium text-ink2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent print:hidden"
            >
              <ArrowUpIcon className="size-3.5" aria-hidden="true" />
              Back to top
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

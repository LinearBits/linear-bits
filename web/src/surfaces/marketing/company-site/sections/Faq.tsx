import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Search, X } from 'lucide-react';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { SectionHeading } from '@/surfaces/marketing/company-site/components/SectionHeading';
import { cn } from '@/lib/utils/cn';
import { FAQ } from '@/surfaces/marketing/company-site/data/sections';

const ENTRIES = FAQ.map((item, index) => ({ ...item, index }));

/** The entries whose question or answer mentions `query` (all of them for a blank query). */
export function matchFaq(query: string): typeof ENTRIES {
  const q = query.trim().toLowerCase();
  if (!q) return ENTRIES;
  return ENTRIES.filter(
    (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q),
  );
}

export function Faq() {
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [query, setQuery] = useState('');
  const baseId = useId();
  const entries = useMemo(() => matchFaq(query), [query]);
  const allOpen = entries.length > 0 && entries.every((item) => open.has(item.index));

  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  return (
    <section id="faq" className="relative py-24">
      <SectionHeading
        eyebrow="FAQ"
        title={<>Questions, answered</>}
        subtitle="The things people ask most about pricing, privacy, and how the three layers fit together."
      />

      <div className="shell mt-12 max-w-3xl">
        <div role="toolbar" aria-label="FAQ tools" className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search questions</span>
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              id="faq-search"
              name="faq-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search questions"
              className="w-full rounded-full border border-edge bg-bg/40 py-2 ps-9 pe-9 text-sm text-ink placeholder:text-ink3 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute end-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink3 hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </label>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={entries.length === 0}
            onClick={() => setOpen(allOpen ? new Set() : new Set(entries.map((i) => i.index)))}
          >
            {allOpen ? (
              <ChevronsDownUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronsUpDown className="size-4" aria-hidden="true" />
            )}
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>

        {entries.length === 0 ? (
          <div role="status" className="glass mt-6 rounded-card p-6 text-center">
            <p className="font-semibold text-ink">No questions match “{query.trim()}”.</p>
            <p className="mt-1 text-sm text-ink2">Try another word, or ask us directly.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setQuery('')}>
                Show all questions
              </button>
              <a href="#contact" className="btn btn-primary">
                Ask a question
              </a>
            </div>
          </div>
        ) : (
          <ul className="mt-6 flex flex-col gap-3">
            {entries.map((item, i) => {
              const isOpen = open.has(item.index);
              const btnId = `${baseId}-q-${item.index}`;
              const panelId = `${baseId}-a-${item.index}`;
              return (
                <Reveal as="li" key={item.q} index={Math.min(i, 3)}>
                  <div className="glass overflow-hidden rounded-card">
                    <h3>
                      <button
                        type="button"
                        id={btnId}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggle(item.index)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start transition-colors hover:bg-accent/5"
                      >
                        <span className="text-base font-semibold text-ink">{item.q}</span>
                        <ChevronDown
                          className={cn(
                            'h-5 w-5 shrink-0 text-accent transition-transform duration-300 motion-reduce:transition-none',
                            isOpen && 'rotate-180',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={btnId}
                      hidden={!isOpen}
                      className="px-5 pb-5 text-sm leading-relaxed text-ink2"
                    >
                      {item.a}
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

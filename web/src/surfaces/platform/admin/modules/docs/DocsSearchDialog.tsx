import { SearchIcon } from 'lucide-react';
import { Dialog } from '@admin/shell/overlays';
import { ML_MODULES } from '@admin/modules/ml/mlModules';
import { DOC_PAGES, HELPER_DETAILS, SYSTEM_COMPONENTS, type DocId } from './docsContent';

export function DocsSearchDialog({
  open,
  query,
  onQueryChange,
  onClose,
  onSelect,
}: {
  open: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onSelect: (id: DocId, item?: { kind: 'model' | 'component'; id: string }) => void;
}) {
  const term = query.trim().toLowerCase();
  const matchingPages = term
    ? DOC_PAGES.filter((page) =>
        [page.title, page.description, page.keywords].join(' ').toLowerCase().includes(term),
      )
    : DOC_PAGES;
  const matchingModels = term
    ? ML_MODULES.filter((module) =>
        [
          module.id,
          module.label,
          module.summary,
          HELPER_DETAILS[module.id]?.method,
          HELPER_DETAILS[module.id]?.input,
          HELPER_DETAILS[module.id]?.consumer,
        ]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    : [];
  const matchingComponents = term
    ? SYSTEM_COMPONENTS.filter((component) =>
        [component.title, component.summary, component.implementation, component.contract]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    : [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={SearchIcon}
      title="Search Docs"
      description="Find a chapter, model, or system component."
      accent="#38bdf8"
      width="max-w-2xl"
    >
      <label className="block">
        <span className="sr-only">Search documentation</span>
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search implementation details"
          className="w-full rounded-lg border border-edge bg-bg px-3 py-2.5 text-sm text-ink outline-none placeholder:text-ink3 focus:border-sky-400"
        />
      </label>
      <div className="mt-4 space-y-4" aria-live="polite">
        {matchingPages.length > 0 ? (
          <section aria-label="Matching chapters">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
              Chapters
            </p>
            <div className="space-y-1">
              {matchingPages.map((page) => (
                <button
                  tabIndex={0}
                  key={page.id}
                  type="button"
                  onClick={() => onSelect(page.id)}
                  className="docs-search-result"
                >
                  <span className="text-xs font-semibold text-ink">{page.title}</span>
                  <span className="block text-[11px] leading-4 text-ink3">{page.description}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {matchingModels.length > 0 ? (
          <section aria-label="Matching Pad helpers">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
              Pad helpers
            </p>
            <div className="space-y-1">
              {matchingModels.map((module) => (
                <button
                  tabIndex={0}
                  key={module.id}
                  type="button"
                  onClick={() => onSelect('models', { kind: 'model', id: module.id })}
                  className="docs-search-result"
                >
                  <span className="text-xs font-semibold text-ink">{module.label}</span>
                  <span className="block text-[11px] leading-4 text-ink3">{module.summary}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {matchingComponents.length > 0 ? (
          <section aria-label="Matching components">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-ink3">
              Components
            </p>
            <div className="space-y-1">
              {matchingComponents.map((component) => (
                <button
                  tabIndex={0}
                  key={component.id}
                  type="button"
                  onClick={() => onSelect('system', { kind: 'component', id: component.id })}
                  className="docs-search-result"
                >
                  <span className="text-xs font-semibold text-ink">{component.title}</span>
                  <span className="block text-[11px] leading-4 text-ink3">{component.summary}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {matchingPages.length + matchingModels.length + matchingComponents.length === 0 ? (
          <p role="status" className="rounded-lg bg-panel2 p-4 text-sm text-ink3">
            No matching documentation.
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { SearchIcon, SparklesIcon, XIcon } from 'lucide-react';

interface AddCommand {
  id: string;
  title: string;
  icon: ReactNode;
  run: () => void;
}

export function CanvasAddMenu({
  panels,
  effects,
  browse,
  onClose,
}: {
  panels: AddCommand[];
  effects: AddCommand[];
  browse?: (() => void) | undefined;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  const groups = [
    { label: 'Panels', commands: panels },
    { label: 'Effects', commands: effects },
  ].map(({ label, commands }) => ({
    label,
    commands: commands.filter(({ title }) => title.toLowerCase().includes(term)),
  }));
  const count = groups.reduce((total, group) => total + group.commands.length, 0);
  const run = (action: () => void) => {
    action();
    onClose();
  };
  const clear = () => {
    setQuery('');
    searchRef.current?.focus();
  };
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.nativeEvent.isComposing ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const inSearch = event.target === searchRef.current;
    const buttons = Array.from(listRef.current?.querySelectorAll('button') ?? []);
    if (!buttons.length) return;
    if (inSearch && event.key === 'Enter') {
      event.preventDefault();
      buttons[0]?.click();
      return;
    }
    const current = buttons.findIndex((button) => button === event.target);
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next =
      event.key === 'ArrowDown' ? current + 1 : current === -1 ? buttons.length - 1 : current - 1;
    (buttons[next] ?? searchRef.current)?.focus();
  };
  return (
    <div onKeyDown={navigate}>
      {panels.length > 0 || effects.length > 0 ? (
        <div className="sticky top-0 flex min-h-11 items-center gap-2 border-b border-border-default bg-overlay px-2.5 text-foreground-lighter focus-within:border-border-brand">
          <SearchIcon aria-hidden className="size-4 shrink-0" />
          <input
            type="search"
            ref={searchRef}
            value={query}
            aria-label="Find panels and effects"
            placeholder="Find panels and effects"
            onChange={(event) => {
              setQuery(event.target.value);
              const panel = listRef.current?.closest('[role=dialog]');
              if (panel) panel.scrollTop = 0;
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none pointer-coarse:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              tabIndex={0}
              type="button"
              aria-label="Clear panel search"
              className="grid size-8 place-items-center rounded-md hover:bg-panel2 focus-visible:outline-accent pointer-coarse:size-11"
              onClick={clear}
            >
              <XIcon aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
      ) : null}
      <div ref={listRef} className="divide-y divide-border-muted">
        {groups.map(({ label, commands }) =>
          commands.length > 0 ? (
            <div key={label} role="group" aria-label={label} className="p-1">
              <div
                aria-hidden
                className="flex items-center justify-between px-2 py-1 text-xs font-medium text-ink3"
              >
                {label}
                <span className="tabular-nums">{commands.length}</span>
              </div>
              {commands.map(({ id, title, icon, run: action }) => (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  onClick={() => run(action)}
                  className="canvas-toolbar__popover-item flex min-h-9 w-full scroll-mt-12 items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm text-foreground-light hover:bg-surface-200 hover:text-ink focus-visible:bg-brand-200/35 focus-visible:outline-accent pointer-coarse:min-h-11"
                >
                  <span aria-hidden className="grid size-4 shrink-0 place-items-center">
                    {icon}
                  </span>
                  <span className="min-w-0 break-words">{title}</span>
                </button>
              ))}
            </div>
          ) : null,
        )}
      </div>
      {term && count === 0 ? (
        <p role="status" className="p-3 text-center text-sm text-ink2">
          No matching panels or effects.
        </p>
      ) : null}
      {browse ? (
        <button
          tabIndex={0}
          type="button"
          className="canvas-toolbar__popover-item flex min-h-11 w-full items-center gap-2 border-t border-border-default bg-surface-75 px-3 text-start text-sm font-medium text-ink hover:bg-surface-200 focus-visible:outline-accent"
          onClick={() => run(browse)}
        >
          <SparklesIcon aria-hidden className="size-4 shrink-0 text-accent" />
          Browse All Assets…
        </button>
      ) : null}
    </div>
  );
}

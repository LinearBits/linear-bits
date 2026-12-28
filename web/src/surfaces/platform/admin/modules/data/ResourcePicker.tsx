import { useMemo, useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { ErrorRetry, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { resourceIcon } from './dataUi';
import { resourceMutationMode, type ResourceMeta } from './resourceApi';

function groupId(group: string): string {
  return `resource-group-${group.replaceAll(/[^a-zA-Z0-9_-]/g, '-')}`;
}

/** The searchable, grouped list of tables this operator may browse. */
export function ResourcePicker({
  catalog,
  loading,
  error,
  selected,
  onSelect,
  onRetry,
}: {
  catalog: ResourceMeta[];
  loading: boolean;
  error: string;
  selected: string;
  onSelect: (name: string) => void;
  onRetry: () => void;
}) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const map = new Map<string, ResourceMeta[]>();
    for (const m of catalog) {
      if (
        needle &&
        !m.label.toLowerCase().includes(needle) &&
        !m.name.toLowerCase().includes(needle) &&
        !m.group.toLowerCase().includes(needle)
      ) {
        continue;
      }
      const arr = map.get(m.group) ?? [];
      arr.push(m);
      map.set(m.group, arr);
    }
    return Array.from(map.entries());
  }, [catalog, query]);

  if (loading) return <LoadingLine>Loading tables…</LoadingLine>;
  if (error) return <ErrorRetry message={error} onRetry={onRetry} />;
  if (catalog.length === 0) return <p className={consoleChrome.empty}>No tables available.</p>;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
          aria-hidden="true"
        />
        <input
          className={cn(inputCls, 'pl-7')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Filter tables"
          placeholder="Filter tables…"
        />
      </div>
      {groups.length === 0 ? <p className={consoleChrome.empty}>No matching tables.</p> : null}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {groups.map(([group, items]) => (
          <div key={group}>
            <p
              id={groupId(group)}
              className="px-1 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink3"
            >
              {group}
            </p>
            <ul aria-labelledby={groupId(group)}>
              {items.map((m) => {
                const Icon = resourceIcon(m.icon);
                const active = m.name === selected;
                const mode = resourceMutationMode(m);
                return (
                  <li key={m.name}>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onSelect(m.name)}
                      aria-pressed={active}
                      className={cn(
                        'flex min-h-8 w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors',
                        active
                          ? 'bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] font-semibold text-accent'
                          : 'text-ink2 hover:bg-panel2',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate" title={m.label}>
                        {m.label}
                      </span>
                      {mode !== 'generic_safe' ? (
                        <span
                          className="text-[9px] uppercase text-ink3"
                          title={
                            mode === 'domain_only'
                              ? `Changes go through ${m.managedBy ?? 'the owning module'}`
                              : 'Read-only'
                          }
                        >
                          {mode === 'domain_only' ? 'owned' : 'ro'}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

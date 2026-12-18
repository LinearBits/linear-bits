import { useMemo, useState } from 'react';
import type { DevToolbarProps } from './types';

/**
 * Lightweight floating DevToolbar shared across Learn, ERP, and Jobs.
 * Returns `null` when `enabled` is false so hosts can gate it behind
 * `import.meta.env.DEV || import.meta.env.MODE === 'staging'`.
 */
export function DevToolbar({
  enabled,
  appSuite,
  scopeLabel,
  telemetryEntries = [],
  flagKeys = [],
  flagOverrides = {},
  onToggleFlag,
}: DevToolbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<'events' | 'flags' | 'scope'>('events');
  const [filter, setFilter] = useState('');

  const filteredEvents = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return telemetryEntries;
    return telemetryEntries.filter(
      (entry) => entry.event.toLowerCase().includes(q) || entry.status.toLowerCase().includes(q),
    );
  }, [filter, telemetryEntries]);

  if (!enabled) return null;

  return (
    <div
      data-testid="linearbits-dev-toolbar"
      style={{ position: 'fixed', bottom: 16, right: 16, zIndex: 9999 }}
    >
      {!isOpen ? (
        <button
          type="button"
          tabIndex={0}
          onClick={() => setIsOpen(true)}
          aria-expanded={false}
          aria-label="Open LinearBits DevToolbar"
        >
          Dev · {appSuite}
        </button>
      ) : (
        <aside
          role="dialog"
          aria-label="LinearBits DevToolbar"
          style={{ width: 360, maxHeight: 420, overflow: 'auto', padding: 12 }}
        >
          <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong>LinearBits Dev · {appSuite}</strong>
            <button type="button" tabIndex={0} onClick={() => setIsOpen(false)}>
              Close
            </button>
          </header>
          <nav
            aria-label="DevToolbar sections"
            style={{ display: 'flex', gap: 8, marginBottom: 8 }}
          >
            <button type="button" tabIndex={0} onClick={() => setTab('events')}>
              Events ({telemetryEntries.length})
            </button>
            <button type="button" tabIndex={0} onClick={() => setTab('flags')}>
              Flags ({Object.keys(flagOverrides).length})
            </button>
            <button type="button" tabIndex={0} onClick={() => setTab('scope')}>
              Scope
            </button>
          </nav>
          {tab === 'events' && (
            <div>
              <input
                type="search"
                aria-label="Filter telemetry events"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter events…"
              />
              <ul>
                {filteredEvents.map((entry) => (
                  <li key={entry.id}>
                    <code>{entry.event}</code> — <span>{entry.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {tab === 'flags' && (
            <ul>
              {flagKeys.map((key) => {
                const override = flagOverrides[key];
                return (
                  <li key={key}>
                    <code>{key}</code>{' '}
                    <button
                      type="button"
                      tabIndex={0}
                      onClick={() =>
                        onToggleFlag?.(
                          key,
                          override === true ? false : override === false ? null : true,
                        )
                      }
                    >
                      {override === undefined ? 'default' : override ? 'forced on' : 'forced off'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {tab === 'scope' && (
            <div>
              <p>Suite: {appSuite}</p>
              <p>Scope: {scopeLabel ?? 'default'}</p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import { inputCls } from '@admin/shell/forms/adminFormUi';
import { CHANNELS } from './configWorkbenchModel';

const TOPICS = [
  { group: 'Site experience', kinds: ['layout', 'brand', 'maintenance', 'banner', 'legal'] },
  { group: 'Products', kinds: ['languages', 'jobs'] },
  { group: 'Operations', kinds: ['limits', 'reports', 'flags', 'preview'] },
];

const KEYWORDS: Readonly<Record<string, string>> = {
  layout: 'home hero slug landing page',
  brand: 'contact support email author founder identity',
  maintenance: 'availability downtime',
  banner: 'message notice dismissal',
  legal: 'terms consent version effective date',
  languages: 'free premium solutions code',
  jobs: 'job companion job board feeds',
  limits: 'quotas caps rate limits games canvas interview comps reports',
  reports: 'schedule recipients business metrics',
  flags: 'switches release toggles',
  preview: 'draft publish save pending changes',
};

const PREFIX = '#config-panel-';

export function ConfigSectionNavigation({
  canViewFlags,
  canManageConfig,
}: {
  readonly canViewFlags: boolean;
  readonly canManageConfig: boolean;
}) {
  const [query, setQuery] = useState('');
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const current = hash.startsWith(PREFIX) ? hash.slice(PREFIX.length) : '';
  const visible = CHANNELS.filter(
    ({ kind }) => (kind !== 'flags' || canViewFlags) && (kind !== 'jobs' || canManageConfig),
  );
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = visible.filter(({ kind, label }) => {
    const text = `${label} ${KEYWORDS[kind] ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  useEffect(() => {
    if (!current) return;
    const panel = document.getElementById(`config-panel-${current}`);
    panel?.scrollIntoView?.({ block: 'nearest' });
    panel?.focus({ preventScroll: true });
  }, [current]);

  const go = (kind: string) => {
    if (kind) void navigate({ search, hash: `${PREFIX}${kind}` });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (words.length) go(matches[0]?.kind ?? '');
  };

  return (
    <nav
      aria-label="Site configuration sections"
      className="space-y-2 border-b border-edge px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-36 flex-1 sm:max-w-56">
          <span className="sr-only">Settings section</span>
          <select
            className={`${inputCls} appearance-none pe-8`}
            value={visible.some(({ kind }) => kind === current) ? current : ''}
            onChange={(event) => go(event.target.value)}
          >
            <option value="" disabled>
              Jump to a section
            </option>
            {TOPICS.map(({ group, kinds }) => (
              <optgroup key={group} label={group}>
                {kinds.map((kind) => {
                  const channel = visible.find((item) => item.kind === kind);
                  return (
                    channel && (
                      <option key={kind} value={kind}>
                        {channel.label}
                      </option>
                    )
                  );
                })}
              </optgroup>
            ))}
          </select>
          <ChevronDownIcon
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-2.5 my-auto h-3.5 w-3.5 text-ink3"
          />
        </label>
        <form onSubmit={submit} role="search" className="relative min-w-36 flex-1 sm:max-w-72">
          <input
            type="search"
            aria-label="Find site settings"
            placeholder="Find site settings"
            className={`${inputCls} pe-8`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button
            tabIndex={0}
            type="submit"
            aria-label="Go to matching setting"
            className="absolute inset-y-0 end-0 grid w-8 place-items-center rounded-md text-ink3 hover:text-ink"
          >
            <SearchIcon aria-hidden="true" className="size-3.5" />
          </button>
        </form>
      </div>
      {words.length > 0 &&
        (matches.length ? (
          <ul aria-label="Matching settings" className="flex flex-wrap gap-1.5">
            {matches.map(({ kind, label }) => (
              <li key={kind}>
                <Link
                  to={{ search, hash: `${PREFIX}${kind}` }}
                  className="block rounded-md border border-edge px-2 py-1 text-xs text-ink2 hover:bg-panel2 hover:text-ink"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-xs text-ink3">
            No matching settings.
          </p>
        ))}
    </nav>
  );
}

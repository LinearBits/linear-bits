import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PinIcon,
  RotateCcwIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { getAdminSiteConfig, putAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { libraryLeadRows } from '@/content/problemFamilies';
import { DEFAULT_LIBRARY_PINS, MAX_LIBRARY_PINS, normalizeLibraryPins } from '@/lib/siteConfig';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton } from '@admin/shell/InfoPopover';
import {
  btnCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { pullAdminCatalogShared } from '../contentSelection';

const SEARCH_LIMIT = 30;

interface CatalogProblem {
  id: string;
  title: string;
  course: string;
}

function catalogProblems(courses: readonly ApiContentCourse[]): CatalogProblem[] {
  const out: CatalogProblem[] = [];
  const seen = new Set<string>();
  for (const course of courses) {
    if (course.archived) continue;
    for (const topic of course.topics ?? []) {
      if (topic.archived) continue;
      for (const item of topic.items ?? []) {
        if (item.kind !== 'problem' || item.archived || item.published === false) continue;
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        out.push({ id: item.id, title: item.title, course: course.title });
      }
    }
  }
  return out;
}

const sameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

/**
 * Library order: the problems the learner Library lists first, in order. Each
 * pin also pulls the rest of its problem family in behind the pins; the
 * preview shows that whole lead. Saved as `libraryPins` in the site config.
 */
export function LibraryOrderPanel() {
  const runtime = useAppRuntime();
  // The admin read needs Site Config view; a Content Studio editor without it
  // still sees the live list, read-only, from the public config.
  const canViewConfig = useAdminPermission('config');
  const canEdit = useAdminPermission('config', 'edit') && canViewConfig;
  const { toast } = useToast();
  const { config: publicConfig, refresh: refreshSiteConfig } = useSiteConfig();
  const publicPins = publicConfig.libraryPins;
  const publicPinsRef = useRef(publicPins);
  publicPinsRef.current = publicPins;
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState('');
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState<string[]>([]);
  const [problems, setProblems] = useState<CatalogProblem[]>([]);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const dataQuery = useAccountQuery(
    accountQuery(
      ['admin', 'content', 'library-order', canViewConfig, attempt],
      async () => {
        const [config, catalog] = await Promise.allSettled([
          canViewConfig ? getAdminSiteConfig() : Promise.resolve(null),
          pullAdminCatalogShared(runtime, { reuseSettled: true }),
        ]);
        const nextProblems =
          catalog.status === 'fulfilled' && catalog.value ? catalogProblems(catalog.value) : [];
        if (!canViewConfig) {
          // publicPins is read once per load: a config refresh must not reset a draft.
          return {
            pins: normalizeLibraryPins(publicPinsRef.current),
            version: '',
            problems: nextProblems,
          };
        }
        if (config.status === 'fulfilled' && config.value) {
          const doc = config.value as { libraryPins?: unknown; configVersion?: string };
          return {
            pins: normalizeLibraryPins(doc.libraryPins),
            version: typeof doc.configVersion === 'string' ? doc.configVersion : '',
            problems: nextProblems,
          };
        }
        throw new Error('Site config unavailable');
      },
      { staleTime: 0 },
    ),
  );
  const loading = dataQuery.isFetching || (dataQuery.isPending && !dataQuery.isError);
  const loadError = dataQuery.error ? dataQuery.error.message || 'Site config unavailable' : '';

  useEffect(() => {
    if (!dataQuery.data) return;
    setSaved(dataQuery.data.pins);
    setDraft(dataQuery.data.pins);
    setVersion(dataQuery.data.version);
    setProblems(dataQuery.data.problems);
  }, [dataQuery.data]);

  const titleById = useMemo(() => new Map(problems.map((p) => [p.id, p.title])), [problems]);
  const pinnedSet = useMemo(() => new Set(draft), [draft]);
  const dirty = !sameList(saved, draft);
  const lead = useMemo(() => libraryLeadRows(draft), [draft]);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return problems
      .filter((p) => p.title.toLowerCase().includes(needle) || p.id.toLowerCase().includes(needle))
      .slice(0, SEARCH_LIMIT);
  }, [problems, query]);

  useUnsavedChangesWarning(dirty, 'library-order');

  const move = (index: number, delta: number) =>
    setDraft((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  const remove = (id: string) => setDraft((current) => current.filter((entry) => entry !== id));
  const add = (id: string) =>
    setDraft((current) =>
      current.includes(id) || current.length >= MAX_LIBRARY_PINS ? current : [...current, id],
    );

  const save = useCallback(() => {
    if (!canEdit || !dirty || saving) return;
    setSaving(true);
    void (async () => {
      try {
        const body: SiteConfig & { expectedVersion?: string } = {
          libraryPins: draft,
          ...(version ? { expectedVersion: version } : {}),
        };
        const result = await putAdminSiteConfig(body);
        if (!result.ok) {
          if (result.status !== 409) {
            toast(result.error, 'bad');
            return;
          }
          // Someone saved the site config in between. Take the stored list and
          // version as the new baseline but keep this draft, so one more Save
          // applies it instead of failing on the stale version again.
          const latest = (await getAdminSiteConfig()) as {
            libraryPins?: unknown;
            configVersion?: string;
          } | null;
          if (latest) {
            setSaved(normalizeLibraryPins(latest.libraryPins));
            if (typeof latest.configVersion === 'string') setVersion(latest.configVersion);
          }
          toast(
            latest
              ? 'Site config changed elsewhere. Loaded the latest; save again to apply your order.'
              : 'Site config changed elsewhere. Nothing was saved.',
            'bad',
          );
          return;
        }
        const doc = result.data as { libraryPins?: unknown; configVersion?: string };
        const pins = normalizeLibraryPins(doc.libraryPins ?? draft);
        setSaved(pins);
        setDraft(pins);
        if (typeof doc.configVersion === 'string') setVersion(doc.configVersion);
        void refreshSiteConfig();
        toast('Library order saved', 'good');
      } finally {
        setSaving(false);
      }
    })();
  }, [canEdit, dirty, draft, refreshSiteConfig, saving, toast, version]);

  const saveScope = useAdminSaveShortcut(save, canEdit && dirty && !saving);

  if (loading) return <LoadingLine>Loading library order…</LoadingLine>;
  if (loadError) {
    return <ErrorRetry message={loadError} onRetry={() => setAttempt((n) => n + 1)} />;
  }

  return (
    <div ref={saveScope} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <p className={consoleChrome.metaLabel}>
              Pinned first · {draft.length} of {MAX_LIBRARY_PINS}
            </p>
            <InfoButton
              label="About pinned problems"
              icon={PinIcon}
              info={{
                title: 'Pinned first',
                summary:
                  'The Library’s Recommended sort lists these first, in this order, then the rest of each one’s problem family. Everything after keeps related problems together.',
                points: [
                  'Find a problem below and pin it; reorder with the arrows.',
                  'Default restores the built-in three (Two sum, Two sum II, 3Sum); an empty list pins nothing.',
                  'Save writes the version-checked libraryPins site-config field.',
                ],
                note: 'Saving needs Site Config edit. Families are curated in code (problemFamilies.ts), not here.',
              }}
            />
          </div>
          {canEdit ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                disabled={sameList(draft, DEFAULT_LIBRARY_PINS)}
                onClick={() => setDraft([...DEFAULT_LIBRARY_PINS])}
              >
                <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden /> Default
              </button>
              <button
                tabIndex={!dirty ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={!dirty}
                onClick={() => setDraft(saved)}
              >
                Discard
              </button>
              <button
                tabIndex={!dirty || saving ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={!dirty || saving}
                onClick={save}
              >
                {saving ? 'Saving…' : 'Save order'}
              </button>
            </div>
          ) : null}
        </div>
        {canEdit ? null : (
          <p className="text-[11px] text-ink3">Read-only: editing needs Site Config edit access.</p>
        )}
        {draft.length === 0 ? (
          <p className="text-[11px] text-ink3">
            Nothing pinned: the Library opens straight on its Recommended order.
          </p>
        ) : (
          <ol className="space-y-0.5" aria-label="Pinned library problems">
            {draft.map((id, index) => (
              <li
                key={id}
                className="flex items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-2 py-1.5 text-xs"
              >
                <span className="w-5 shrink-0 text-center font-mono text-[11px] text-ink3">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{titleById.get(id) ?? id}</span>
                  <span className="block truncate font-mono text-[10px] text-ink3">{id}</span>
                </span>
                {problems.length > 0 && !titleById.has(id) ? (
                  <span className="text-[10px] text-bad">Not in catalog</span>
                ) : null}
                {canEdit ? (
                  <span className="flex shrink-0 items-center gap-0.5">
                    <button
                      tabIndex={0}
                      type="button"
                      className="grid h-6 w-6 place-items-center rounded-md text-ink3 hover:bg-panel2 disabled:opacity-30"
                      aria-label={`Move ${titleById.get(id) ?? id} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      className="grid h-6 w-6 place-items-center rounded-md text-ink3 hover:bg-panel2 disabled:opacity-30"
                      aria-label={`Move ${titleById.get(id) ?? id} down`}
                      disabled={index === draft.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      className="grid h-6 w-6 place-items-center rounded-md text-ink3 hover:bg-panel2 hover:text-bad"
                      aria-label={`Unpin ${titleById.get(id) ?? id}`}
                      onClick={() => remove(id)}
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {canEdit ? (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center gap-2">
              <SearchIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              <input
                className={inputCls}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a problem to pin"
                aria-label="Find a problem to pin"
              />
            </div>
            {query.trim() && matches.length === 0 ? (
              <p className="text-[11px] text-ink3">No problems match.</p>
            ) : null}
            {matches.length > 0 ? (
              <ul className="space-y-0.5" aria-label="Problems to pin">
                {matches.map((problem) => {
                  const pinned = pinnedSet.has(problem.id);
                  return (
                    <li key={problem.id} className="flex items-center gap-2 px-1 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{problem.title}</span>
                        <span className="block truncate font-mono text-[10px] text-ink3">
                          {problem.id} · {problem.course}
                        </span>
                      </span>
                      <button
                        tabIndex={0}
                        type="button"
                        className={btnCls}
                        disabled={pinned || draft.length >= MAX_LIBRARY_PINS}
                        onClick={() => add(problem.id)}
                      >
                        <PinIcon className="h-3.5 w-3.5" aria-hidden /> {pinned ? 'Pinned' : 'Pin'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-1">
          <p className={consoleChrome.metaLabel}>Library opens with</p>
          <InfoButton
            label="About the Library preview"
            info={{
              title: 'Library opens with',
              summary:
                'After these, the rest follows Recommended order: rows a learner can open first, each followed by its family.',
              points: [
                'Pinned rows carry the pin; family chips name the family a row belongs to.',
                'Learners can switch to Course path, Open first, Most asked and the column sorts from the Library toolbar.',
              ],
            }}
          />
        </div>
        {lead.length === 0 ? (
          <p className="text-[11px] text-ink3">Recommended order from the first row.</p>
        ) : (
          <ol className="space-y-0.5" aria-label="Library lead preview">
            {lead.map((row, index) => (
              <li
                key={row.id}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1 text-xs',
                  !row.pinned && 'text-ink3',
                )}
              >
                <span className="w-5 shrink-0 text-center font-mono text-[11px] text-ink3">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{titleById.get(row.id) ?? row.id}</span>
                {row.pinned ? (
                  <PinIcon className="h-3 w-3 shrink-0 text-accent" aria-label="Pinned" />
                ) : null}
                {row.family ? (
                  <span className={cn(consoleChrome.badge, 'shrink-0')}>{row.family.title}</span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

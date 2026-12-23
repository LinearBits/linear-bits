/**
 * Pattern library — the global Code Echoes browser.
 *
 * Where the Echoes panel answers "where does THIS block recur?", this answers
 * "what patterns run through the whole library?". Every named concept group,
 * searchable, each with its simulation, reach, and cross-problem connections, plus
 * a real "you've connected N of M patterns" progress header wired to the
 * persistent discovery store. Reuses the panel's GroupCard verbatim.
 */
import { useMemo, useState } from 'react';
import { SearchIcon, SparklesIcon } from 'lucide-react';
import type { EchoIndex } from '@/lib/echoes';
import { echoGroupsForLanguage } from '@/lib/echoes/language';
import { loadEchoIndex, loadedEchoIndex } from '@/content/echoes';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useEchoConnections } from '@/store/patterns/echoConnections';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { GroupCard } from './TypeAlongEchoesPanel';
import { completionPercent } from '@/lib/utils/completionPercent';

const echoIndexQuery = accountQuery<EchoIndex>(['learning', 'echo-index'], () => loadEchoIndex(), {
  staleTime: Infinity,
});

function useEchoIndex(): { index: EchoIndex | null; failed: boolean } {
  const initial = loadedEchoIndex();
  const result = useAccountQuery(echoIndexQuery, { enabled: !initial });
  const index = initial ?? result.data ?? null;
  return { index, failed: !index && result.isError };
}

export function TypeAlongPatternsBrowser() {
  const { index, failed } = useEchoIndex();
  const connections = useEchoConnections();
  const [programmingLanguage] = useProgrammingLanguage();
  const [query, setQuery] = useState('');

  const conceptGroups = useMemo(
    () =>
      index
        ? echoGroupsForLanguage(
            index.groups.filter((group) => group.concept),
            programmingLanguage,
          )
        : [],
    [index, programmingLanguage],
  );
  const conceptById = useMemo(() => new Map(index?.concepts.map((c) => [c.id, c]) ?? []), [index]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conceptGroups;
    return conceptGroups.filter((g) => {
      const c = g.concept ? conceptById.get(g.concept) : undefined;
      return `${g.label} ${c?.blurb ?? ''}`.toLowerCase().includes(needle);
    });
  }, [conceptGroups, query, conceptById]);

  const total = conceptGroups.length;
  const done = useMemo(
    () => conceptGroups.filter((g) => connections.discovered[g.key]).length,
    [conceptGroups, connections],
  );
  const pct = completionPercent(done, total);

  return (
    <div className="echo-lib">
      <div className="echo-lib__head">
        <span className="echo-panel__badge">
          <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
        </span>
        <div className="echo-panel__headline">
          <span className="echo-panel__title">Pattern library</span>
          <span className="echo-panel__sub">
            {index && index.stats.problems > 0
              ? `The ideas that recur across all ${index.stats.problems} problems`
              : 'The ideas that recur across the problem library'}
          </span>
        </div>
      </div>

      {index && total > 0 ? (
        <>
          <div className="echo-lib__prog">
            <span>
              {done} of {total} patterns connected
            </span>
            <span className="echo-panel__bar" aria-hidden>
              <span className="echo-panel__bar-fill" style={{ width: `${pct}%` }} />
            </span>
          </div>

          <label className="echo-lib__search">
            <SearchIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patterns…"
              aria-label="Search patterns"
            />
          </label>
        </>
      ) : null}

      {!index ? (
        <p className="echo-panel__note">
          {failed ? 'Pattern library unavailable offline.' : 'Loading the library…'}
        </p>
      ) : index.groups.length === 0 ? (
        <p className="echo-panel__note">
          The pattern library is not bundled in this browser. Sign in free to see echoes for the
          block you are typing.
        </p>
      ) : filtered.length === 0 ? (
        <p className="echo-panel__note">No patterns match “{query}”.</p>
      ) : (
        <div className="echo-panel__groups">
          {filtered.map((g) => (
            <GroupCard key={g.key} group={g} index={index} currentId={undefined} />
          ))}
        </div>
      )}
    </div>
  );
}

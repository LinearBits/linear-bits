import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { replaceAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { jobsAtCompanyLink } from '@/lib/navigation/jobsRoute';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import { freeRoomEntryHref } from '@/surfaces/marketing/home/walkRoomHref';
import { problemRoom, problemRoomLine, requireMemoryTopic } from '@/lib/memory/memoryLanguage';
import './companyPortal.css';

type CompanyDef = Readonly<{
  id: string;
  name: string;
  color: string;
  tagline: string;
  /** Our suggested focus — not interview data, so no shares or timings. */
  suggestedFocus: string;
  /** Suggested order to study, first is where to start. */
  patterns: readonly Readonly<{ name: string; topicId: string; note: string }>[];
  /** Topics whose halls to walk, each with the invariant to rehearse. */
  rooms: readonly Readonly<{ topicId: string; invariant: string }>[];
}>;

export type CompanyPattern = Readonly<{
  name: string;
  note: string;
  guide: string;
  district: string;
  cue: string;
}>;

export type CompanyRoom = Readonly<{
  title: string;
  guide: string;
  district: string;
  slug: string;
  invariant: string;
}>;

export type CompanyData = Readonly<{
  id: string;
  name: string;
  color: string;
  tagline: string;
  suggestedFocus: string;
  patterns: readonly CompanyPattern[];
  rooms: readonly CompanyRoom[];
}>;

const COMPANY_DEFS: readonly CompanyDef[] = [
  {
    id: 'meta',
    name: 'Meta',
    color: '#0668E1',
    tagline: 'Pointer convergence, subarray sums and tree levels.',
    suggestedFocus:
      'Our suggested focus for Meta prep: pointer convergence, palindrome bounds, subarray sums and tree levels, practised until you can explain the invariant without notes.',
    patterns: [
      { name: 'Two Pointers & Binary Invariants', topicId: 'two-pointers', note: 'Start here' },
      { name: 'Graph Traversal & BFS', topicId: 'bfs', note: 'Then' },
      { name: 'Sliding Window Frames', topicId: 'sliding-window', note: 'Then' },
      { name: 'Binary Tree Divide-and-Conquer', topicId: 'trees', note: 'Finally' },
    ],
    rooms: [
      { topicId: 'two-pointers', invariant: 'left < right; if (sum > target) right-- else left++' },
      {
        topicId: 'sliding-window',
        invariant: 'right expands window; left contracts while window is valid',
      },
      {
        topicId: 'bfs',
        invariant: 'FIFO queue ensures shortest path level order; visited set avoids cycles',
      },
    ],
  },
  {
    id: 'google',
    name: 'Google',
    color: '#EA4335',
    tagline: 'Dependency graphs, cached subproblems and monotonic bounds.',
    suggestedFocus:
      'Our suggested focus for Google prep: graph ordering, dynamic programming and monotonic structures. Practise explaining the invariant and adapting a solution when the constraints change.',
    patterns: [
      {
        name: 'Graph Traversal & Topological Ordering',
        topicId: 'topological-sort',
        note: 'Start here',
      },
      {
        name: 'Dynamic Programming & DAG Subproblems',
        topicId: 'dynamic-programming',
        note: 'Then',
      },
      { name: 'Monotonic Queue & Window Extrema', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Prefix Sum & Cumulative Ledger', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'monotonic-stack',
        invariant: 'Monotonic decreasing stack pops violators to find next greater element',
      },
      {
        topicId: 'dynamic-programming',
        invariant: 'dp[i] depends strictly on cached subproblems dp[i-1]',
      },
      { topicId: 'bfs', invariant: 'Topological sort queue pops nodes with inDegree == 0' },
    ],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    color: '#FF9900',
    tagline: 'Tree levels, sliding-window streams and monotonic peaks.',
    suggestedFocus:
      'Our suggested focus for Amazon prep: tree levels, shortest paths, sliding-window rate limits and monotonic windows, alongside the Leadership Principles.',
    patterns: [
      { name: 'BFS & Tree Level Traversal', topicId: 'bfs', note: 'Start here' },
      { name: 'Sliding Window Rate Limiters', topicId: 'sliding-window', note: 'Then' },
      { name: 'Monotonic Stack & Inventory Peaks', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Prefix Sum & Range Ledgers', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'sliding-window',
        invariant: 'right expands window; left contracts while capacity exceeded',
      },
      { topicId: 'trees', invariant: 'Divide and conquer left and right subtrees recursively' },
      {
        topicId: 'monotonic-stack',
        invariant: 'Pop stack while current height >= stack top to calculate bounded water',
      },
    ],
  },
  {
    id: 'bloomberg',
    name: 'Bloomberg',
    color: '#4338CA',
    tagline: 'Order books, price ticks and string parsing.',
    suggestedFocus:
      'Our suggested focus for Bloomberg prep: data-structure design (LRU cache, heaps, order books), monotonic price ticks and two-pointer arrays.',
    patterns: [
      { name: 'Two Pointers & Array Convergence', topicId: 'two-pointers', note: 'Start here' },
      { name: 'Monotonic Stack & Stock Span', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Prefix Sum & Ledger Offsets', topicId: 'prefix-sum', note: 'Then' },
      { name: 'Binary Search Trees & Range Queries', topicId: 'trees', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'two-pointers',
        invariant: 'left < right; sorted array converges in O(n) without nested loops',
      },
      {
        topicId: 'monotonic-stack',
        invariant: 'Stack stores [price, span]; pop while price >= current',
      },
      {
        topicId: 'prefix-sum',
        invariant: 'cumulative[r] - cumulative[l-1] yields subarray sum in O(1)',
      },
    ],
  },
  {
    id: 'uber',
    name: 'Uber',
    color: '#18181B',
    tagline: 'Transit networks, shortest-path dispatch and rolling windows.',
    suggestedFocus:
      'Our suggested focus for Uber prep: graph dispatch, shortest-path BFS and Dijkstra, interval scheduling and rolling demand windows.',
    patterns: [
      { name: 'Graph Transit & Shortest Path', topicId: 'bfs', note: 'Start here' },
      { name: 'Intervals & Schedule Merging', topicId: 'intervals', note: 'Then' },
      { name: 'Sliding Window Surge Dispatch', topicId: 'sliding-window', note: 'Then' },
      { name: 'Prefix Sum & Geo Grid Offsets', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      { topicId: 'bfs', invariant: 'Queue level order processes nearest available drivers first' },
      {
        topicId: 'two-pointers',
        invariant: 'Two pointers step across interval endpoints to detect collisions',
      },
      {
        topicId: 'sliding-window',
        invariant: 'Expand window for surge; contract when interval expires',
      },
    ],
  },
];

/** Onboarding room slugs for the topics whose `/start` id differs. */
const WALK_SLUG: Readonly<Record<string, string>> = {
  'dynamic-programming': 'dp',
};

function companyFromDef(def: CompanyDef): CompanyData {
  return {
    ...def,
    patterns: def.patterns.map(({ name, topicId, note }) => {
      const topic = requireMemoryTopic(topicId);
      const room = topic.featuredRoom ? problemRoom(topic.featuredRoom) : null;
      return {
        name,
        note,
        guide: topic.guide,
        district: topic.district,
        cue: room ? `${room.title} room — ${problemRoomLine(room)}. ${room.cue}` : topic.cue,
      };
    }),
    rooms: def.rooms.map(({ topicId, invariant }) => {
      const topic = requireMemoryTopic(topicId);
      return {
        title: topic.hall ?? topic.label,
        guide: topic.guide,
        district: topic.district,
        slug: WALK_SLUG[topic.id] ?? topic.id,
        invariant,
      };
    }),
  };
}

export const COMPANIES_DATA: Readonly<Record<string, CompanyData>> = Object.fromEntries(
  COMPANY_DEFS.map((def) => [def.id, companyFromDef(def)]),
);

function readCompanyFromUrl(): string {
  if (typeof window === 'undefined') return 'meta';
  const params = new URLSearchParams(window.location.search);
  const c = params.get('company')?.toLowerCase();
  // Own keys only: `?company=constructor` (or `__proto__`) found a built-in and
  // the page threw reading its patterns.
  return c && Object.hasOwn(COMPANIES_DATA, c) ? c : 'meta';
}

export function CompanyPortalPage() {
  const [selectedCompanyKey, setSelectedCompanyKey] = useState<string>(readCompanyFromUrl);

  useEffect(() => {
    const sync = () => setSelectedCompanyKey(readCompanyFromUrl());
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const selectCompany = useCallback((key: string) => {
    if (!Object.hasOwn(COMPANIES_DATA, key)) return;
    setSelectedCompanyKey(key);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (key === 'meta') url.searchParams.delete('company');
      else url.searchParams.set('company', key);
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  const company: CompanyData = (COMPANIES_DATA[selectedCompanyKey] ??
    COMPANIES_DATA.meta) as CompanyData;
  useSeoRoute('company-prep');
  const jobsAccess = useJobsAccess();

  const companyKeys = useMemo(() => Object.keys(COMPANIES_DATA), []);

  return (
    <div className="company-portal-page">
      <header className="company-portal-header">
        <div className="company-portal-header__wrap">
          <span className="company-portal-pill">Company-Specific DSA Preparation</span>
          <h1 className="company-portal-title">
            Targeted Algorithm Invariants for Top Tech On-Sites
          </h1>
          <p className="company-portal-subtitle">
            Our suggested pattern focus for each company, in the order we would study it, with the
            memory rooms to walk for each pattern. A study plan, not interview data.
          </p>

          <nav className="company-tabs" aria-label="Target companies">
            {companyKeys.map((key) => {
              const c = COMPANIES_DATA[key];
              if (!c) return null;
              const isActive = key === company.id;
              return (
                <button
                  key={key}
                  type="button"
                  className={`company-tab ${isActive ? 'is-active' : ''}`}
                  onClick={() => selectCompany(key)}
                  aria-pressed={isActive}
                >
                  <CompanyAvatar company={{ id: c.id, name: c.name, color: c.color }} size="sm" />
                  <span>{c.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="company-portal-body">
        <section className="company-overview-card">
          <div className="company-overview-card__header">
            <div className="company-overview-card__title-row">
              <CompanyAvatar
                company={{ id: company.id, name: company.name, color: company.color }}
                size="lg"
              />
              <div>
                <h2 className="company-name">{company.name}: our suggested focus</h2>
                <p className="company-tagline">{company.tagline}</p>
              </div>
            </div>
            <div className="company-overview-card__actions">
              <CtaLink
                href={`/start?pace=sprint&company=${company.id}&ref=company_portal`}
                className="company-sprint-btn"
                ariaLabel={`Start 14-Day ${company.name} Sprint`}
              >
                Start 14-Day {company.name} Sprint →
              </CtaLink>
              {jobsAccess ? (
                <CtaLink
                  href={jobsAtCompanyLink(company.name)}
                  className="company-roles-btn"
                  ariaLabel={`Open roles at ${company.name} in Jobs`}
                >
                  Open roles at {company.name}
                </CtaLink>
              ) : null}
            </div>
          </div>
          <p className="company-focus-text">{company.suggestedFocus}</p>
        </section>

        <section className="company-patterns-section">
          <h3 className="section-heading">Suggested Pattern Focus</h3>
          <ol className="pattern-bars">
            {company.patterns.map((pat) => (
              <li key={pat.name} className="pattern-bar-card">
                <div className="pattern-bar-header">
                  <span className="pattern-bar-name">{pat.name}</span>
                  <span className="pattern-bar-pct">{pat.note}</span>
                </div>
                <div className="pattern-bar-room">
                  <strong>
                    {pat.guide} · {pat.district}:
                  </strong>{' '}
                  {pat.cue}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="company-rooms-section">
          <h3 className="section-heading">Memory rooms to walk for {company.name}</h3>
          <div className="rooms-grid">
            {company.rooms.map((room) => (
              <div key={room.title} className="room-card">
                <div className="room-card__header">
                  <span className="room-badge">
                    Guide: {room.guide} · {room.district}
                  </span>
                  <h4 className="room-title">{room.title}</h4>
                </div>
                <div className="room-card__invariant">
                  <code>{room.invariant}</code>
                </div>
                <CtaLink
                  href={freeRoomEntryHref({ company: company.id, ref: 'company_portal' })}
                  className="room-walk-btn"
                  ariaLabel={`Try the free room before ${room.title}`}
                >
                  Try the free room: Two Sum (3 min) →
                </CtaLink>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

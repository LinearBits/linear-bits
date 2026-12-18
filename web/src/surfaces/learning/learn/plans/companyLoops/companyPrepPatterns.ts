import { problemRoom, problemRoomLine, requireMemoryTopic } from '@/lib/memory/memoryLanguage';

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

type CompanyPattern = Readonly<{
  name: string;
  note: string;
  guide: string;
  district: string;
  cue: string;
}>;

type CompanyRoom = Readonly<{
  title: string;
  guide: string;
  district: string;
  slug: string;
  invariant: string;
}>;

export type CompanyPrepPatternGuide = Readonly<{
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
    tagline: 'Two pointers, graph searches and sliding windows.',
    suggestedFocus:
      'Start with a sorted array. Explain which pointer you can move without skipping a valid pair, then try the same reasoning on a sliding window.',
    patterns: [
      { name: 'Two pointers on sorted arrays', topicId: 'two-pointers', note: 'Start here' },
      { name: 'Breadth-first search', topicId: 'bfs', note: 'Then' },
      { name: 'Sliding windows', topicId: 'sliding-window', note: 'Then' },
      { name: 'Binary tree recursion', topicId: 'trees', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'two-pointers',
        invariant:
          'Stop when the sum matches. If it is too large, move the right pointer left. Otherwise, move the left pointer right.',
      },
      {
        topicId: 'sliding-window',
        invariant:
          'For a minimum window, record each valid window and shrink it from the left until a required character is missing.',
      },
      {
        topicId: 'bfs',
        invariant:
          'Mark nodes when you add them to the queue. In an unweighted graph, the first visit gives the shortest distance.',
      },
    ],
  },
  {
    id: 'google',
    name: 'Google',
    color: '#EA4335',
    tagline: 'Dependencies, dynamic programming and prefix sums.',
    suggestedFocus:
      'Draw a graph of course prerequisites. Find a valid order, then explain how you would detect a cycle.',
    patterns: [
      { name: 'Topological sorting', topicId: 'topological-sort', note: 'Start here' },
      { name: 'Dynamic programming on graphs', topicId: 'dynamic-programming', note: 'Then' },
      { name: 'Monotonic stacks', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Prefix sums', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'monotonic-stack',
        invariant:
          'For the next greater element, pop indices while the current value exceeds the value at the top.',
      },
      {
        topicId: 'dynamic-programming',
        invariant: 'Define what each state stores and compute the states it depends on first.',
      },
      {
        topicId: 'bfs',
        invariant:
          'Queue courses with no remaining prerequisites. Each completed course reduces the counts for its dependents.',
      },
    ],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    color: '#FF9900',
    tagline: 'Tree traversal, time windows and stacks.',
    suggestedFocus:
      'Count requests in the last minute. Decide when to remove an old request and what happens at the exact cutoff.',
    patterns: [
      { name: 'Level-order tree traversal', topicId: 'bfs', note: 'Start here' },
      { name: 'Sliding window rate limits', topicId: 'sliding-window', note: 'Then' },
      { name: 'Next greater element', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Range sums', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'sliding-window',
        invariant: 'Remove expired requests before counting requests in the current time window.',
      },
      {
        topicId: 'trees',
        invariant:
          'For level order, process the current queue length before starting the next level.',
      },
      {
        topicId: 'monotonic-stack',
        invariant: 'Keep unresolved indices on the stack until a larger value arrives.',
      },
    ],
  },
  {
    id: 'bloomberg',
    name: 'Bloomberg',
    color: '#4338CA',
    tagline: 'Price sequences, stock spans and range sums.',
    suggestedFocus:
      'For each price, count consecutive days ending today when the price was at most today’s price. Try two equal prices in a row.',
    patterns: [
      { name: 'Two pointers on sorted arrays', topicId: 'two-pointers', note: 'Start here' },
      { name: 'Stock span with a monotonic stack', topicId: 'monotonic-stack', note: 'Then' },
      { name: 'Range sums with prefix sums', topicId: 'prefix-sum', note: 'Then' },
      { name: 'Range queries in binary search trees', topicId: 'trees', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'two-pointers',
        invariant: 'In a sorted array, move past the smaller value when the sum is too low.',
      },
      {
        topicId: 'monotonic-stack',
        invariant:
          'Pop prices less than or equal to today’s price and add their spans to today’s span.',
      },
      {
        topicId: 'prefix-sum',
        invariant:
          'If prefix[i] sums the first i values, the sum from l through r is prefix[r + 1] − prefix[l].',
      },
    ],
  },
  {
    id: 'uber',
    name: 'Uber',
    color: '#18181B',
    tagline: 'Routes, overlapping trips and demand over time.',
    suggestedFocus:
      'Find the route with the fewest stops. Then give each road a different travel time and explain why the fastest route might change.',
    patterns: [
      { name: 'Shortest paths', topicId: 'bfs', note: 'Start here' },
      { name: 'Merging intervals', topicId: 'intervals', note: 'Then' },
      { name: 'Sliding windows for demand', topicId: 'sliding-window', note: 'Then' },
      { name: 'Grid sums with prefix sums', topicId: 'prefix-sum', note: 'Finally' },
    ],
    rooms: [
      {
        topicId: 'bfs',
        invariant:
          'With equal travel times per edge, breadth-first search reaches the closest stops first.',
      },
      {
        topicId: 'two-pointers',
        invariant:
          'For two sorted lists of trips, advance past the trip that ends first after checking for overlap.',
      },
      {
        topicId: 'sliding-window',
        invariant: 'Add each new request and remove those that fall outside the time window.',
      },
    ],
  },
];

/** Onboarding room slugs for the topics whose `/start` id differs. */
const WALK_SLUG: Readonly<Record<string, string>> = {
  'dynamic-programming': 'dp',
};

function companyFromDef(def: CompanyDef): CompanyPrepPatternGuide {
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

const COMPANIES_PATTERN_DATA: Readonly<Record<string, CompanyPrepPatternGuide>> =
  Object.fromEntries(COMPANY_DEFS.map((def) => [def.id, companyFromDef(def)]));

export function getCompanyPrepPatterns(companyId: string): CompanyPrepPatternGuide | null {
  const key = companyId.trim().toLowerCase();
  if (!key || !Object.hasOwn(COMPANIES_PATTERN_DATA, key)) return null;
  return COMPANIES_PATTERN_DATA[key] ?? null;
}

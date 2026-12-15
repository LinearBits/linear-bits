import type { QuestionCategory } from '@/platform/api/interviewApi';

export type Difficulty = 'easy' | 'medium' | 'hard';
type LibraryFocus = 'coding' | 'system-design' | 'behavioral' | 'general';

export interface LibraryQuestion {
  id: string;
  text: string;
  category: QuestionCategory;
  difficulty: Difficulty;
  focus: LibraryFocus;
  tags: string[];
}

export const QUESTION_LIBRARY: LibraryQuestion[] = [
  // --- coding ---
  {
    id: 'two-sum-hashmap',
    text: 'Given an array of integers and a target, return the indices of the two numbers that add up to the target.',
    category: 'coding',
    difficulty: 'easy',
    focus: 'coding',
    tags: ['arrays', 'hash-map', 'two-pointers'],
  },
  {
    id: 'reverse-linked-list',
    text: 'Reverse a singly linked list, both iteratively and recursively.',
    category: 'coding',
    difficulty: 'easy',
    focus: 'coding',
    tags: ['linked-list', 'pointers', 'recursion'],
  },
  {
    id: 'valid-parentheses',
    text: 'Determine whether a string of brackets is validly balanced.',
    category: 'coding',
    difficulty: 'easy',
    focus: 'coding',
    tags: ['stack', 'strings'],
  },
  {
    id: 'merge-intervals',
    text: 'Given a collection of intervals, merge all overlapping intervals.',
    category: 'coding',
    difficulty: 'medium',
    focus: 'coding',
    tags: ['intervals', 'sorting', 'arrays'],
  },
  {
    id: 'lru-cache-design',
    text: 'Implement an LRU cache with O(1) get and put operations.',
    category: 'coding',
    difficulty: 'medium',
    focus: 'coding',
    tags: ['hash-map', 'linked-list', 'cache', 'design'],
  },
  {
    id: 'number-of-islands',
    text: 'Count the number of islands in a 2D grid of land and water cells.',
    category: 'coding',
    difficulty: 'medium',
    focus: 'coding',
    tags: ['graphs', 'bfs', 'dfs', 'matrix'],
  },
  {
    id: 'course-schedule-topo',
    text: 'Given course prerequisites, determine whether all courses can be finished.',
    category: 'coding',
    difficulty: 'medium',
    focus: 'coding',
    tags: ['graphs', 'topological-sort', 'cycle-detection'],
  },
  {
    id: 'word-ladder-bfs',
    text: 'Find the length of the shortest transformation sequence between two words changing one letter at a time.',
    category: 'coding',
    difficulty: 'hard',
    focus: 'coding',
    tags: ['bfs', 'graphs', 'strings'],
  },
  {
    id: 'median-two-sorted-arrays',
    text: 'Find the median of two sorted arrays in logarithmic time.',
    category: 'coding',
    difficulty: 'hard',
    focus: 'coding',
    tags: ['binary-search', 'arrays', 'divide-and-conquer'],
  },
  {
    id: 'edit-distance-dp',
    text: 'Compute the minimum number of edits to transform one string into another.',
    category: 'coding',
    difficulty: 'hard',
    focus: 'coding',
    tags: ['dynamic-programming', 'strings'],
  },
  {
    id: 'kth-largest-heap',
    text: 'Find the kth largest element in an unsorted array.',
    category: 'coding',
    difficulty: 'medium',
    focus: 'coding',
    tags: ['heap', 'quickselect', 'arrays'],
  },
  {
    id: 'serialize-binary-tree',
    text: 'Design an algorithm to serialize and deserialize a binary tree.',
    category: 'coding',
    difficulty: 'hard',
    focus: 'coding',
    tags: ['trees', 'dfs', 'serialization'],
  },

  // --- technical (concepts) ---
  {
    id: 'explain-event-loop',
    text: 'Explain how the JavaScript event loop processes the call stack, microtasks, and macrotasks.',
    category: 'technical',
    difficulty: 'medium',
    focus: 'general',
    tags: ['javascript', 'concurrency', 'event-loop'],
  },
  {
    id: 'sql-index-tradeoffs',
    text: 'When would you add a database index, and what are the write-time and storage tradeoffs?',
    category: 'technical',
    difficulty: 'medium',
    focus: 'general',
    tags: ['databases', 'sql', 'indexing', 'performance'],
  },
  {
    id: 'http-vs-https',
    text: 'Describe the TLS handshake and what guarantees HTTPS provides over HTTP.',
    category: 'technical',
    difficulty: 'easy',
    focus: 'general',
    tags: ['networking', 'security', 'tls', 'http'],
  },
  {
    id: 'acid-vs-base',
    text: 'Compare ACID and BASE consistency models and when each is appropriate.',
    category: 'technical',
    difficulty: 'medium',
    focus: 'general',
    tags: ['databases', 'consistency', 'transactions'],
  },
  {
    id: 'big-o-analysis',
    text: 'Walk through the time and space complexity of a nested loop over a sorted array.',
    category: 'technical',
    difficulty: 'easy',
    focus: 'coding',
    tags: ['complexity', 'big-o', 'analysis'],
  },
  {
    id: 'garbage-collection',
    text: 'Explain how a generational garbage collector works and what a stop-the-world pause is.',
    category: 'technical',
    difficulty: 'hard',
    focus: 'general',
    tags: ['memory', 'runtime', 'garbage-collection'],
  },
  {
    id: 'rest-vs-graphql',
    text: 'Contrast REST and GraphQL API design and the tradeoffs in over-fetching and caching.',
    category: 'technical',
    difficulty: 'medium',
    focus: 'general',
    tags: ['api', 'rest', 'graphql', 'design'],
  },
  {
    id: 'immutability-benefits',
    text: 'Why does immutability simplify reasoning about concurrent code and state management?',
    category: 'technical',
    difficulty: 'easy',
    focus: 'general',
    tags: ['functional', 'state', 'concurrency'],
  },

  // --- system-design ---
  {
    id: 'design-url-shortener',
    text: 'Design a URL shortening service like Bit.ly, including key generation and redirects.',
    category: 'system-design',
    difficulty: 'medium',
    focus: 'system-design',
    tags: ['scalability', 'hashing', 'databases', 'caching'],
  },
  {
    id: 'design-news-feed',
    text: 'Design a social media news feed that ranks and delivers posts to millions of users.',
    category: 'system-design',
    difficulty: 'hard',
    focus: 'system-design',
    tags: ['fan-out', 'caching', 'ranking', 'scalability'],
  },
  {
    id: 'design-rate-limiter',
    text: 'Design a distributed rate limiter and discuss token bucket versus sliding window.',
    category: 'system-design',
    difficulty: 'medium',
    focus: 'system-design',
    tags: ['rate-limiting', 'distributed-systems', 'algorithms'],
  },
  {
    id: 'design-chat-system',
    text: 'Design a real-time chat system supporting presence, delivery receipts, and offline messages.',
    category: 'system-design',
    difficulty: 'hard',
    focus: 'system-design',
    tags: ['websockets', 'messaging', 'real-time', 'scalability'],
  },
  {
    id: 'design-typeahead',
    text: 'Design an autocomplete/typeahead service that returns suggestions within tens of milliseconds.',
    category: 'system-design',
    difficulty: 'medium',
    focus: 'system-design',
    tags: ['trie', 'caching', 'latency', 'search'],
  },
  {
    id: 'design-object-storage',
    text: 'Design a distributed object storage service like S3 with durability and consistency guarantees.',
    category: 'system-design',
    difficulty: 'hard',
    focus: 'system-design',
    tags: ['storage', 'replication', 'durability', 'distributed-systems'],
  },
  {
    id: 'design-notification-service',
    text: 'Design a multi-channel notification service handling email, SMS, and push at scale.',
    category: 'system-design',
    difficulty: 'medium',
    focus: 'system-design',
    tags: ['queues', 'fan-out', 'reliability', 'scalability'],
  },
  {
    id: 'design-key-value-store',
    text: 'Design a distributed key-value store and explain consistent hashing and quorum reads.',
    category: 'system-design',
    difficulty: 'hard',
    focus: 'system-design',
    tags: ['consistent-hashing', 'replication', 'consistency', 'databases'],
  },

  // --- behavioral ---
  {
    id: 'tell-me-about-yourself',
    text: 'Walk me through your background and what led you to apply for this role.',
    category: 'behavioral',
    difficulty: 'easy',
    focus: 'behavioral',
    tags: ['introduction', 'motivation', 'career'],
  },
  {
    id: 'conflict-with-teammate',
    text: 'Tell me about a time you disagreed with a teammate and how you resolved it.',
    category: 'behavioral',
    difficulty: 'medium',
    focus: 'behavioral',
    tags: ['conflict', 'collaboration', 'communication'],
  },
  {
    id: 'biggest-failure',
    text: 'Describe a significant failure or mistake and what you learned from it.',
    category: 'behavioral',
    difficulty: 'medium',
    focus: 'behavioral',
    tags: ['failure', 'growth', 'ownership'],
  },
  {
    id: 'tight-deadline',
    text: 'Give an example of delivering a project under a tight deadline with competing priorities.',
    category: 'behavioral',
    difficulty: 'medium',
    focus: 'behavioral',
    tags: ['prioritization', 'time-management', 'delivery'],
  },
  {
    id: 'lead-without-authority',
    text: 'Tell me about a time you influenced a decision or led an effort without formal authority.',
    category: 'behavioral',
    difficulty: 'hard',
    focus: 'behavioral',
    tags: ['leadership', 'influence', 'ownership'],
  },
  {
    id: 'handle-ambiguity',
    text: 'Describe a project with unclear requirements and how you drove it to a decision.',
    category: 'behavioral',
    difficulty: 'hard',
    focus: 'behavioral',
    tags: ['ambiguity', 'decision-making', 'initiative'],
  },
  {
    id: 'critical-feedback',
    text: 'Tell me about a time you received critical feedback and how you responded.',
    category: 'behavioral',
    difficulty: 'easy',
    focus: 'behavioral',
    tags: ['feedback', 'growth', 'self-awareness'],
  },
  {
    id: 'mentored-someone',
    text: 'Describe how you have mentored or onboarded a more junior engineer.',
    category: 'behavioral',
    difficulty: 'medium',
    focus: 'behavioral',
    tags: ['mentorship', 'collaboration', 'leadership'],
  },

  // --- general ---
  {
    id: 'why-this-company',
    text: 'Why are you interested in this company specifically, and what draws you to our mission?',
    category: 'general',
    difficulty: 'easy',
    focus: 'general',
    tags: ['motivation', 'culture-fit', 'research'],
  },
  {
    id: 'strengths-weaknesses',
    text: 'What do you consider your greatest strength and an area you are actively working to improve?',
    category: 'general',
    difficulty: 'easy',
    focus: 'general',
    tags: ['self-awareness', 'growth'],
  },
  {
    id: 'five-year-goals',
    text: 'Where do you see your career heading over the next few years?',
    category: 'general',
    difficulty: 'easy',
    focus: 'general',
    tags: ['career', 'goals', 'motivation'],
  },
  {
    id: 'questions-for-us',
    text: 'What questions do you have for us about the team, the role, or the company?',
    category: 'general',
    difficulty: 'easy',
    focus: 'general',
    tags: ['engagement', 'curiosity', 'closing'],
  },
];

export interface LibraryFilter {
  query?: string;
  category?: QuestionCategory | 'all';
  difficulty?: Difficulty | 'all';
  focus?: LibraryFocus | 'all';
}

export function searchLibrary(filter: LibraryFilter = {}): LibraryQuestion[] {
  const { query, category = 'all', difficulty = 'all', focus = 'all' } = filter;
  const needle = query?.trim().toLowerCase() ?? '';

  return QUESTION_LIBRARY.filter((q) => {
    if (category !== 'all' && q.category !== category) return false;
    if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
    if (focus !== 'all' && q.focus !== focus) return false;
    if (needle) {
      const haystack = `${q.text} ${q.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

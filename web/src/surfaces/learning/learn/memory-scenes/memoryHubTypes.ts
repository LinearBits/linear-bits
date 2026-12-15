export const MEMORY_HUB_ALGORITHM_IDS = [
  'backtracking',
  'graphs',
  'binary-search',
  'greedy',
  'sliding-window',
  'sorting',
  'intervals',
  'prefix-sum',
  'math',
  'streams-io',
] as const;

export type AlgorithmMemoryFamilyId = (typeof MEMORY_HUB_ALGORITHM_IDS)[number];
type AlgorithmMemoryAccent = 'blue' | 'amber' | 'mint' | 'violet' | 'pink' | 'lime' | 'rose';

export type AlgorithmMemoryCatalogItem = {
  id?: string;
  title: string;
  tags: readonly string[];
};

type AlgorithmMemoryClassifier = {
  titleIncludes: readonly string[];
  tags: readonly string[];
};

export type AlgorithmMemoryDistrict = {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  mnemonic: string;
  accent: AlgorithmMemoryAccent;
  classifier: AlgorithmMemoryClassifier;
  fallback?: boolean;
};

type AlgorithmMemoryTheme = {
  name: string;
  premise: string;
  accent: AlgorithmMemoryAccent;
};

type AlgorithmMemoryRitual = {
  rhythm: string;
  steps: readonly [string, string, string, string];
};

export type AlgorithmMemoryFamily = {
  id: AlgorithmMemoryFamilyId;
  title: string;
  shortTitle: string;
  summary: string;
  theme: AlgorithmMemoryTheme;
  ritual: AlgorithmMemoryRitual;
  districts: readonly AlgorithmMemoryDistrict[];
};

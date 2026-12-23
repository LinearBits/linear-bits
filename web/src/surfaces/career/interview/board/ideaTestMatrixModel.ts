import {
  ideaRowFlagKey,
  isIdeaRowKey,
  type IdeaNote,
  type IdeaNoteMetaPatch,
} from './ideaBoardDocument';
import { readJsonListSafe, rowsMissingFromList } from './ideaAlgorithmKit';

export type TestCategory = 'array' | 'string' | 'tree' | 'graph' | 'custom';

export interface TestCaseItem {
  id: string;
  category: TestCategory;
  input: string;
  expected: string;
  reason: string;
  checked: boolean;
  stored?: boolean;
}

export const PRESET_TEST_CASES: TestCaseItem[] = [
  {
    id: 'tc-empty',
    category: 'array',
    input: '[]',
    expected: '0 / null / []',
    reason: 'Zero-element boundary (empty collection)',
    checked: true,
  },
  {
    id: 'tc-single',
    category: 'array',
    input: '[42]',
    expected: 'Base case return',
    reason: 'Single element (cannot pair or step)',
    checked: true,
  },
  {
    id: 'tc-duplicates',
    category: 'array',
    input: '[2, 2, 2, 2]',
    expected: 'Proper count / no infinite loop',
    reason: 'Identical repeated elements',
    checked: false,
  },
  {
    id: 'tc-negatives',
    category: 'array',
    input: '[-10, -5, 0, 3, 8]',
    expected: 'Signed arithmetic / absolute bounds',
    reason: 'Negative values and zero crossing',
    checked: false,
  },
  {
    id: 'tc-overflow',
    category: 'array',
    input: '[2^31 - 1, 1]',
    expected: 'Safe 64-bit or BigInt handling',
    reason: 'Integer 32-bit overflow boundary',
    checked: false,
  },
  {
    id: 'tc-str-special',
    category: 'string',
    input: '"   A man, a plan... "',
    expected: 'Sanitized alpha-numeric',
    reason: 'Whitespace, punctuation, casing',
    checked: false,
  },
  {
    id: 'tc-tree-skewed',
    category: 'tree',
    input: '1 -> 2 -> 3 -> 4 (degenerate)',
    expected: 'Stack overflow safe',
    reason: 'Skewed tree degenerate O(N) recursion depth',
    checked: false,
  },
  {
    id: 'tc-graph-disconnect',
    category: 'graph',
    input: 'Nodes [0,1,2,3], Edges [[0,1]]',
    expected: 'Check all connected components',
    reason: 'Disconnected components & isolated vertices',
    checked: false,
  },
];

export const TEST_CATEGORIES: readonly { value: TestCategory; label: string }[] = [
  { value: 'array', label: 'Array' },
  { value: 'string', label: 'String' },
  { value: 'tree', label: 'Tree' },
  { value: 'graph', label: 'Graph' },
  { value: 'custom', label: 'Custom' },
];

export const TEST_MAX_CASES = 60;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function rowData(
  note: IdeaNote,
  id: string | null,
  item: Record<string, unknown>,
): Partial<TestCaseItem> {
  const key = id ? ideaRowFlagKey(id) : null;
  const flag = key ? note.meta[key] : undefined;
  if (typeof flag === 'boolean') {
    return { checked: flag };
  }
  if (typeof flag === 'string') {
    try {
      const parsed = JSON.parse(flag);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          ...(typeof parsed.checked === 'boolean' ? { checked: parsed.checked } : {}),
          ...(typeof parsed.input === 'string' ? { input: parsed.input } : {}),
          ...(typeof parsed.expected === 'string' ? { expected: parsed.expected } : {}),
          ...(typeof parsed.reason === 'string' ? { reason: parsed.reason } : {}),
          ...(typeof parsed.category === 'string' &&
          TEST_CATEGORIES.some((c) => c.value === parsed.category)
            ? { category: parsed.category as TestCategory }
            : {}),
        };
      }
    } catch {
      // Malformed stored state reads as unchecked.
    }
  }
  return { checked: item.checked === true };
}

export function readTestCases(note: IdeaNote): TestCaseItem[] {
  const listed = readJsonListSafe<Record<string, unknown>>(
    note.meta.testCases,
    PRESET_TEST_CASES as unknown as Record<string, unknown>[],
    (item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null,
  );
  const known = new Set(listed.map((item) => (typeof item.id === 'string' ? item.id : '')));
  const raw = [
    ...listed,
    ...rowsMissingFromList<Record<string, unknown>>(note.meta, known, (value, id) =>
      typeof value.input === 'string' ? { ...value, id } : null,
    ),
  ];
  const taken = new Set<string>();
  return raw.slice(0, TEST_MAX_CASES).map((item, index) => {
    const own = typeof item.id === 'string' && item.id ? item.id : '';
    const base = own || `tc-${index}`;
    let id = base;
    for (let copy = 2; taken.has(id); copy++) id = `${base}-${copy}`;
    taken.add(id);
    const stored = !!own && id === own;
    const row = rowData(note, stored ? id : null, item);
    return {
      id,
      category:
        row.category ??
        (TEST_CATEGORIES.some((option) => option.value === item.category)
          ? (item.category as TestCategory)
          : 'custom'),
      input: row.input ?? text(item.input),
      expected: row.expected ?? text(item.expected),
      reason: row.reason ?? text(item.reason),
      checked: row.checked ?? item.checked === true,
      stored,
    };
  });
}

export function clearedTestTicks(tests: readonly TestCaseItem[]): IdeaNoteMetaPatch {
  const patch: IdeaNoteMetaPatch = {};
  for (const test of tests) {
    const key = test.stored ? ideaRowFlagKey(test.id) : null;
    if (key) patch[key] = null;
  }
  return patch;
}

export function clearedAllTestTicks(note: IdeaNote): IdeaNoteMetaPatch {
  const patch: IdeaNoteMetaPatch = {};
  for (const key of Object.keys(note.meta)) if (isIdeaRowKey(key)) patch[key] = null;
  return patch;
}

export const storedTestCases = (tests: readonly TestCaseItem[]) =>
  tests.map(({ stored: _stored, ...test }) => test);

export const testRowJson = (test: Omit<TestCaseItem, 'id' | 'stored'>) =>
  JSON.stringify({
    checked: test.checked,
    input: test.input,
    expected: test.expected,
    reason: test.reason,
    category: test.category,
  });

export function testCoverage(tests: readonly TestCaseItem[]) {
  const passed = tests.filter((test) => test.checked).length;
  return {
    total: tests.length,
    passed,
    percent: tests.length ? Math.round((passed / tests.length) * 100) : 0,
  };
}

export function testSuiteText(tests: readonly TestCaseItem[]): string {
  return tests
    .map(
      (test, index) =>
        `// Test ${index + 1}: ${test.reason}\nexpect(solve(${test.input})).toEqual(${test.expected});`,
    )
    .join('\n\n');
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from './types';
import { loadProblemBrief } from './loadProblemBrief';

const mocks = vi.hoisted(() => ({ pullContentProblem: vi.fn() }));

const item = {
  id: 'prep-arrays-two-sum',
  pluginId: 'prep-arrays-two-sum',
  kind: 'problem',
  title: 'Two Sum',
  tags: ['hash-maps'],
  status: 'todo',
  prereqs: [],
  courseId: 'arrays',
  topicId: 'hash-maps',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: [],
  learningObjectives: [],
  contentVersion: '1.0.0',
} satisfies Item;

const inputs = [
  { id: 'example-1', label: 'Example 1', value: { nums: [2, 7, 11, 15], target: 9 } },
];

describe('loadProblemBrief', () => {
  beforeEach(() => mocks.pullContentProblem.mockReset());

  it('uses only the entitlement-painted per-item problem payload', async () => {
    mocks.pullContentProblem.mockResolvedValue({
      id: item.pluginId,
      title: item.title,
      difficulty: 'Easy',
      summary: 'Find the pair in sorted order.',
      narrative: 'Move the pointer that improves the running sum.',
      pattern: 'Two pointers',
      tags: ['two-pointers'],
      solutions: [],
      quiz: [],
    });

    const brief = await loadProblemBrief(item, mocks.pullContentProblem, inputs);

    expect(mocks.pullContentProblem).toHaveBeenCalledWith(item.pluginId, item.id);
    expect(brief?.statements).toEqual([
      'Find the pair in sorted order.',
      'Move the pointer that improves the running sum.',
    ]);
    expect(brief?.pattern).toBe('Two pointers');
    expect(brief?.runnerCases[0]?.comparator).toEqual({
      kind: 'unordered',
      expected: [2, 4],
    });
  });

  it('fails closed before requesting a hard-locked item', async () => {
    await expect(
      loadProblemBrief({ ...item, locked: true }, mocks.pullContentProblem, inputs),
    ).resolves.toBeNull();
    expect(mocks.pullContentProblem).not.toHaveBeenCalled();
  });

  it('shows the installed practice statement and example under the problem access check', async () => {
    const practice = {
      ...item,
      id: 'ext-java-telemetry-gap',
      pluginId: 'ext-java-telemetry-gap',
      title: 'The Telemetry Gap',
      courseId: 'java-micro-coding',
      topicId: 'java-values-types',
    };
    mocks.pullContentProblem.mockResolvedValue({
      summary: 'Find the gap between readings.',
      narrative: 'A stored copy with its example fences.',
    });

    const brief = await loadProblemBrief(practice, mocks.pullContentProblem, inputs);
    expect(brief?.points).toEqual([
      {
        kind: 'description',
        label: 'Description',
        text: expect.stringContaining('Read two signed 32-bit readings in either order.'),
      },
    ]);
    expect(brief?.cases).toEqual([{ label: 'Example', input: '-12 15', output: '27' }]);
    expect(brief?.runnerCases).toEqual([]);

    mocks.pullContentProblem.mockResolvedValue({ locked: true });
    await expect(loadProblemBrief(practice, mocks.pullContentProblem, inputs)).resolves.toBeNull();
  });

  it('loads the statement from a read-tier catalog item', async () => {
    mocks.pullContentProblem.mockResolvedValue({
      id: item.pluginId,
      title: item.title,
      difficulty: 'Easy',
      summary: 'Find the pair in sorted order.',
      narrative: 'Move the pointer that improves the running sum.',
      pattern: 'Two pointers',
      tags: ['two-pointers'],
      solutions: [],
      quiz: [],
      locked: true,
      unlock: { access: 'read', min_plan: 'pro' },
    });

    const brief = await loadProblemBrief(
      { ...item, locked: true, unlock: { access: 'read', min_plan: 'pro' } },
      mocks.pullContentProblem,
      inputs,
    );

    expect(mocks.pullContentProblem).toHaveBeenCalledWith(item.pluginId, item.id);
    expect(brief?.statements).toEqual([
      'Find the pair in sorted order.',
      'Move the pointer that improves the running sum.',
    ]);
    expect(brief?.pattern).toBe('Two pointers');
    expect(brief?.statements.join(' ')).not.toContain('O(');
  });

  it('keeps a read-tier API body after fetch instead of dropping it', async () => {
    mocks.pullContentProblem.mockResolvedValue({
      id: item.pluginId,
      title: item.title,
      difficulty: 'Easy',
      summary: 'Read-tier summary.',
      narrative: 'Read-tier story.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
      tags: [],
      solutions: [],
      quiz: [],
      locked: true,
      unlock: { access: 'read', min_plan: 'pro' },
    });

    const brief = await loadProblemBrief(item, mocks.pullContentProblem, inputs);

    expect(brief?.statements).toEqual(['Read-tier summary.', 'Read-tier story.']);
    expect(brief?.statements.join(' ')).not.toContain('O(n)');
  });

  it('trusts the read-tier catalog lock when a stale API payload omits its lock marker', async () => {
    mocks.pullContentProblem.mockResolvedValue({
      id: item.pluginId,
      title: item.title,
      difficulty: 'Easy',
      summary: 'Read-tier summary.',
      narrative: 'Read-tier story.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
      tags: [],
      solutions: [],
      quiz: [],
    });

    const brief = await loadProblemBrief(
      { ...item, locked: true, unlock: { access: 'read', min_plan: 'pro' } },
      mocks.pullContentProblem,
      inputs,
    );

    expect(brief?.statements).toEqual(['Read-tier summary.', 'Read-tier story.']);
    expect(brief?.statements.join(' ')).not.toContain('O(n)');
  });

  it('never serializes executable plugin inputs into a read-tier brief', async () => {
    const readItem = {
      ...item,
      id: 'read-tier-problem',
      pluginId: 'read-tier-problem',
      locked: true,
      unlock: { access: 'read' as const, min_plan: 'pro' as const },
    };
    const executableInputs = [
      {
        id: 'private-runtime-payload',
        label: 'Example',
        value: {
          input: 'race',
          code: 'SECRET_REFERENCE_SOLUTION',
          time: 'O(n)',
          notes: 'SECRET_AUTHOR_NOTES',
        },
      },
    ];
    mocks.pullContentProblem.mockResolvedValue({
      id: readItem.pluginId,
      title: readItem.title,
      difficulty: 'Medium',
      summary: 'Check whether the text reads the same in both directions.',
      narrative: 'Move inward from both ends.',
      tags: [],
      solutions: [],
      quiz: [],
      locked: true,
      unlock: { access: 'read', min_plan: 'pro' },
    });

    const brief = await loadProblemBrief(readItem, mocks.pullContentProblem, executableInputs);

    expect(brief?.runnerCases).toEqual([]);
    expect(JSON.stringify(brief)).not.toContain('SECRET_REFERENCE_SOLUTION');
    expect(JSON.stringify(brief)).not.toContain('SECRET_AUTHOR_NOTES');
    expect(JSON.stringify(brief?.cases ?? [])).not.toContain('SECRET_REFERENCE_SOLUTION');
  });

  it('honors a client-computed read tier when the static item has no lock marker', async () => {
    const staticReadItem = {
      ...item,
      id: 'client-computed-read-tier',
      pluginId: 'client-computed-read-tier',
    };
    mocks.pullContentProblem.mockResolvedValue({
      id: staticReadItem.pluginId,
      title: staticReadItem.title,
      difficulty: 'Medium',
      summary: 'A presentation-safe summary.',
      timeComplexity: 'SECRET_TIME_COMPLEXITY',
      spaceComplexity: 'SECRET_SPACE_COMPLEXITY',
      tags: [],
      solutions: [],
      quiz: [],
    });
    const executableInputs = [
      {
        id: 'private-runtime-payload',
        label: 'Example',
        value: { input: 'race', code: 'STATIC_REFERENCE_SOLUTION' },
      },
    ];

    const brief = await loadProblemBrief(
      staticReadItem,
      mocks.pullContentProblem,
      executableInputs,
      { withholdExecutableInputs: true },
    );

    expect(JSON.stringify(brief)).not.toContain('STATIC_REFERENCE_SOLUTION');
    expect(JSON.stringify(brief)).not.toContain('SECRET_TIME_COMPLEXITY');
    expect(JSON.stringify(brief)).not.toContain('SECRET_SPACE_COMPLEXITY');
  });

  it('keeps a public Free item runnable when the body API is temporarily unavailable', async () => {
    mocks.pullContentProblem.mockResolvedValue(null);
    const brief = await loadProblemBrief(item, mocks.pullContentProblem, inputs);
    expect(brief?.statements[0]).toMatch(/not necessarily sorted|add up to target/i);
    expect(brief?.statements[0]).not.toBe('Solve Two Sum.');
    expect(brief?.pattern).toBe('Hash map');
    expect(brief?.runnerCases).toHaveLength(3);
    expect(
      brief?.runnerCases.every((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
    ).toBe(true);
  });

  it('fills Basic Calculator read-tier I/O from the public slice without plugin payloads', async () => {
    const calculator = {
      ...item,
      id: 'prep-stacks-queues-basic-calculator',
      pluginId: 'prep-stacks-queues-basic-calculator',
      title: 'Basic Calculator',
      locked: true as const,
      unlock: { access: 'read' as const, min_plan: 'pro' as const },
    };
    mocks.pullContentProblem.mockResolvedValue({
      id: calculator.pluginId,
      title: calculator.title,
      difficulty: 'Medium',
      summary: "Stack (push res+sign on '(')",
      pattern: "Stack (push res+sign on '(')",
      tags: ['stack'],
      solutions: [],
      quiz: [],
      locked: true,
      unlock: { access: 'read', min_plan: 'pro' },
    });
    const brief = await loadProblemBrief(calculator, mocks.pullContentProblem, [
      {
        id: 'bc1',
        label: 'secret-live',
        value: { s: '(1+(4+5+2)-3)', code: 'SECRET_REFERENCE_SOLUTION' },
      },
    ]);

    expect(brief?.statements[0]).toMatch(/parentheses/);
    expect(brief?.statements[1]).not.toBe('Use the examples to verify each state change.');
    expect(brief?.cases).toHaveLength(2);
    expect(brief?.cases.map((entry) => entry.output)).toEqual(['= 9', '= -4']);
    expect(JSON.stringify(brief)).not.toContain('SECRET_REFERENCE_SOLUTION');
    expect(JSON.stringify(brief)).not.toMatch(/scan each number with its pending sign/i);
    expect(brief?.runnerCases).toEqual([]);
  });

  it('falls back to catalog chrome for a read-tier item when the body API is down', async () => {
    mocks.pullContentProblem.mockResolvedValue(null);
    const brief = await loadProblemBrief(
      { ...item, locked: true, unlock: { access: 'read', min_plan: 'pro' } },
      mocks.pullContentProblem,
      inputs,
    );
    expect(mocks.pullContentProblem).toHaveBeenCalledWith(item.pluginId, item.id);
    expect(brief?.statements[0]).toMatch(/not necessarily sorted|add up to target/i);
    expect(brief?.statements[0]).not.toBe('Solve Two Sum.');
    expect(brief?.statements.join(' ')).not.toContain('O(');
  });
});

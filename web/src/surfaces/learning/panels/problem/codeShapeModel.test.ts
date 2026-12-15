import { beforeAll, describe, expect, it } from 'vitest';
import { loadLanguageExtension } from '@/lib/editor/languageExtension';
import { buildCodeShapeModel } from './codeShapeModel';

beforeAll(async () => {
  await loadLanguageExtension('java');
  await loadLanguageExtension('python');
  await loadLanguageExtension('go');
  await loadLanguageExtension('javascript');
});

describe('buildCodeShapeModel', () => {
  it('maps nested Java control flow to loop orbits, gates, and exits', () => {
    const model = buildCodeShapeModel(
      `class Search {
  int find(int[] values) {
    for (int value : values) {
      while (value > 0) {
        if (value == 2) return value;
        value--;
      }
    }
    return -1;
  }
}`,
      'java',
    );

    expect(model.nodes.map((node) => node.kind)).toEqual([
      'loop',
      'loop',
      'condition',
      'return',
      'return',
    ]);
    expect(model.maxDepth).toBe(2);
    expect(model.counts).toEqual({ loop: 2, condition: 1, return: 2 });
    expect(model.nodes[1]?.parentLoopId).toBe(model.nodes[0]?.id);
    expect(model.nodes[2]?.parentLoopId).toBe(model.nodes[1]?.id);
    expect(model.nodes.at(-1)?.parentLoopId).toBeNull();
  });

  it('uses Python indentation and syntax nodes without matching comments or strings', () => {
    const model = buildCodeShapeModel(
      `def locate(values):
    note = "for if return"
    # while return
    for value in values:
        if value > 4:
            return value
    return None`,
      'python',
    );

    expect(model.nodes.map(({ kind, line, depth }) => ({ kind, line, depth }))).toEqual([
      { kind: 'loop', line: 4, depth: 1 },
      { kind: 'condition', line: 5, depth: 1 },
      { kind: 'return', line: 6, depth: 1 },
      { kind: 'return', line: 7, depth: 1 },
    ]);
  });

  it('returns a stable empty shape for plain or unfinished source', () => {
    expect(buildCodeShapeModel('value = \"if for return\"', 'python').nodes).toEqual([]);
    expect(() => buildCodeShapeModel('for (', 'java')).not.toThrow();
  });

  it('finishes the syntax tree before reading landmarks near the end of a long draft', () => {
    const filler = Array.from({ length: 720 }, (_, index) => `    value_${index} = ${index}`).join(
      '\n',
    );
    const model = buildCodeShapeModel(
      `def long_solution(values):
${filler}
    for value in values:
        if value > 10:
            return value
    return None`,
      'python',
    );

    expect(model.counts).toEqual({ loop: 1, condition: 1, return: 2 });
    expect(model.nodes[0]?.line).toBeGreaterThan(700);
  });

  it('treats a Java switch as one decision gate', () => {
    const java = buildCodeShapeModel(
      `class A {
  int f(int x) {
    switch (x) {
      case 1: return 1;
      default: return 0;
    }
  }
}`,
      'java',
    );

    expect(java.counts).toEqual({ loop: 0, condition: 1, return: 2 });
    expect(java.nodes.filter((node) => node.kind === 'condition')).toHaveLength(1);
    const javaGate = java.nodes.find((node) => node.kind === 'condition');
    expect(javaGate?.source).toBe('switch (x) {');
    expect(
      java.nodes.filter((node) => node.kind === 'return').map((node) => node.parentConditionId),
    ).toEqual([javaGate?.id, javaGate?.id]);
  });

  it('treats a Python match as one gate and excludes yield from exits', () => {
    const python = buildCodeShapeModel(
      `def values(items):
    match items:
        case [head, *_]:
            yield head
        case _:
            return None`,
      'python',
    );

    expect(python.counts).toEqual({ loop: 0, condition: 1, return: 1 });
    expect(python.nodes.filter((node) => node.kind === 'condition')).toHaveLength(1);
    expect(python.nodes.some((node) => node.source.includes('yield'))).toBe(false);
    const pythonGate = python.nodes.find((node) => node.kind === 'condition');
    const pythonReturn = python.nodes.find((node) => node.kind === 'return');
    expect(pythonGate?.source).toBe('match items:');
    expect(pythonReturn?.parentConditionId).toBe(pythonGate?.id);
  });

  it('links each return to its nearest enclosing condition', () => {
    const model = buildCodeShapeModel(
      `def classify(values):
    for value in values:
        if value > 0:
            if value % 2:
                return value
            return -value
    return 0`,
      'python',
    );

    const conditions = model.nodes.filter((node) => node.kind === 'condition');
    const returns = model.nodes.filter((node) => node.kind === 'return');
    expect(conditions).toHaveLength(2);
    expect(returns).toHaveLength(3);
    expect(conditions[1]?.parentConditionId).toBe(conditions[0]?.id);
    expect(returns.map((node) => node.parentConditionId)).toEqual([
      conditions[1]?.id,
      conditions[0]?.id,
      null,
    ]);
    expect(returns.slice(0, 2).every((node) => node.parentLoopId !== null)).toBe(true);
    expect(returns[2]?.parentLoopId).toBeNull();
  });

  it('maps Go range loops, gates, and returns to their structural parents', () => {
    const model = buildCodeShapeModel(
      `package main

func firstPositive(values []int) int {
    for _, value := range values {
        if value > 0 {
            return value
        }
    }
    return -1
}`,
      'go',
    );

    expect(model.counts).toEqual({ loop: 1, condition: 1, return: 2 });
    const loop = model.nodes.find((node) => node.kind === 'loop');
    const condition = model.nodes.find((node) => node.kind === 'condition');
    const returns = model.nodes.filter((node) => node.kind === 'return');
    expect(condition?.parentLoopId).toBe(loop?.id);
    expect(returns[0]?.parentLoopId).toBe(loop?.id);
    expect(returns[0]?.parentConditionId).toBe(condition?.id);
    expect(returns[1]?.parentLoopId).toBeNull();
    expect(returns[1]?.parentConditionId).toBeNull();
  });

  it('starts a fresh loop ancestry inside a nested function scope', () => {
    const model = buildCodeShapeModel(
      `def outer(values):
    for value in values:
        def helper(items):
            for item in items:
                return item
        return helper(values)`,
      'python',
    );

    const loops = model.nodes.filter((node) => node.kind === 'loop');
    const returns = model.nodes.filter((node) => node.kind === 'return');
    expect(loops.map(({ depth, parentLoopId }) => ({ depth, parentLoopId }))).toEqual([
      { depth: 1, parentLoopId: null },
      { depth: 1, parentLoopId: null },
    ]);
    expect(returns[0]?.parentLoopId).toBe(loops[1]?.id);
    expect(returns[1]?.parentLoopId).toBe(loops[0]?.id);
    expect(loops[0]?.scopeId).not.toBe(loops[1]?.scopeId);
    expect(returns[0]?.scopeId).toBe(loops[1]?.scopeId);
    expect(returns[1]?.scopeId).toBe(loops[0]?.scopeId);
  });

  it('keeps separate Go methods in separate executable scopes', () => {
    const model = buildCodeShapeModel(
      `package main

type worker struct{}

func (worker) first(values []int) int {
    for _, value := range values {
        return value
    }
    return 0
}

func (worker) second(values []int) int {
    for _, value := range values {
        return value
    }
    return 0
}`,
      'go',
    );

    const loops = model.nodes.filter((node) => node.kind === 'loop');
    const returns = model.nodes.filter((node) => node.kind === 'return');
    expect(loops).toHaveLength(2);
    expect(loops[0]?.scopeId).not.toBe(loops[1]?.scopeId);
    expect(returns.slice(0, 2).every((node) => node.scopeId === loops[0]?.scopeId)).toBe(true);
    expect(returns.slice(2).every((node) => node.scopeId === loops[1]?.scopeId)).toBe(true);
  });

  it('links a ternary return to its own condition when another ternary shares the line', () => {
    const model = buildCodeShapeModel(
      `class Choice {
  int pick(boolean first, boolean second) {
    int cached = first ? 1 : 0; return second ? 2 : 3;
  }
}`,
      'java',
    );

    const conditions = model.nodes.filter((node) => node.kind === 'condition');
    const returnNode = model.nodes.find((node) => node.kind === 'return');
    expect(conditions).toHaveLength(2);
    expect(returnNode?.parentConditionId).toBe(conditions[1]?.id);
    expect(returnNode?.parentConditionId).not.toBe(conditions[0]?.id);
    expect(returnNode?.scopeId).toBe(conditions[1]?.scopeId);
  });
});

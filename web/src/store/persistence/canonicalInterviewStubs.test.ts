import { describe, expect, it } from 'vitest';
import {
  CANONICAL_INTERVIEW_STUBS,
  getCanonicalInterviewStub,
  toScratchOptionsFromStub,
} from './canonicalInterviewStubs';

describe('canonicalInterviewStubs', () => {
  it('contains exactly 25 canonical algorithm & design interview stubs', () => {
    expect(CANONICAL_INTERVIEW_STUBS.length).toBe(25);
  });

  it('every stub contains required enterprise fields', () => {
    const ids = new Set<string>();
    for (const stub of CANONICAL_INTERVIEW_STUBS) {
      expect(stub.id.length).toBeGreaterThan(0);
      expect(ids.has(stub.id)).toBe(false);
      ids.add(stub.id);

      expect(stub.title.length).toBeGreaterThan(0);
      expect(['Easy', 'Medium', 'Hard']).toContain(stub.difficulty);
      expect(stub.pattern.length).toBeGreaterThan(0);
      expect(stub.summary.length).toBeGreaterThan(0);
      expect(
        stub.typescriptContent.includes('function') || stub.typescriptContent.includes('class'),
      ).toBe(true);
      expect(stub.pythonContent.length).toBeGreaterThan(0);
      expect(stub.tags.length).toBeGreaterThan(0);
    }
  });

  it('annotates Python stubs with Python types, which the runner evaluates at def time', () => {
    for (const stub of CANONICAL_INTERVIEW_STUBS) {
      expect(stub.pythonContent, stub.id).not.toMatch(
        /(?:[:(,]\s*|->\s*)(?:string|number|boolean)\b/,
      );
    }
  });

  it('resolves canonical stubs by exact id and common aliases', () => {
    expect(getCanonicalInterviewStub('two-sum-sorted')?.id).toBe('two-sum-sorted');
    expect(getCanonicalInterviewStub('two-sum')?.id).toBe('two-sum-sorted');
    expect(getCanonicalInterviewStub('valid-parentheses')?.id).toBe('validate-parentheses-core');
    expect(getCanonicalInterviewStub('lru-cache')?.id).toBe('lru-cache-core');
    expect(getCanonicalInterviewStub('reverse-linked-list')?.id).toBe('reverse-linked-list');
    expect(getCanonicalInterviewStub('climbing-stairs')?.id).toBe('climbing-stairs');
  });

  it('converts canonical stub to valid scratch options', () => {
    const stub = getCanonicalInterviewStub('two-sum-sorted')!;
    const tsOptions = toScratchOptionsFromStub(stub, 'typescript');
    expect(tsOptions.title).toBe('Two Sum II - Input Array Is Sorted Scratch');
    expect(tsOptions.type).toBe('code');
    expect(tsOptions.codeLang).toBe('typescript');
    expect(tsOptions.problemId).toBe('two-sum-sorted');
    expect(tsOptions.content).toContain('function twoSum');

    const pyOptions = toScratchOptionsFromStub(stub, 'python');
    expect(pyOptions.codeLang).toBe('python');
    expect(pyOptions.content).toContain('def two_sum');
  });
});

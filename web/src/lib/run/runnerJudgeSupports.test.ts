import { beforeAll, describe, expect, it } from 'vitest';
import { runnerJudgeSupports, runnerVariantSupportReady } from './verifiedLanguages';
import { TRUSTED_JUDGE_SUPPORT } from './judgeSupport.generated';

describe('runnerJudgeSupports against the generated judge manifest', () => {
  // The generated manifest loads via dynamic import (see verifiedLanguages.ts) so it
  // isn't in every screen's static bundle; wait for it before asserting on real catalog data.
  beforeAll(() => runnerVariantSupportReady());

  it('requires an exact published problem, content version, and language', () => {
    expect(runnerJudgeSupports('prep-arrays-jump-game', '1.0.0', 'go')).toBe(true);
    expect(runnerJudgeSupports('prep-arrays-jump-game', 'stale', 'go')).toBe(false);
    expect(runnerJudgeSupports('prep-arrays-jump-game', '1.0.0', 'typescript')).toBe(false);
    expect(runnerJudgeSupports('missing-problem', '1.0.0', 'go')).toBe(false);
  });

  it('exposes only runner-attested judge languages for catalog problems', () => {
    expect(runnerJudgeSupports('climbing-stairs', '1.0.0', 'go')).toBe(true);
    expect(runnerJudgeSupports('climbing-stairs', '1.0.0', 'java')).toBe(true);
    expect(runnerJudgeSupports('imp-0-02-clone-graph', '1.0.0', 'python')).toBe(true);
    expect(runnerJudgeSupports('imp-0-02-clone-graph', '1.0.0', 'java')).toBe(true);
    // A real negative keeps this case honest: the streams/file problems certify
    // Go and Python only, so Java must still be refused for one of them.
    expect(runnerJudgeSupports('file-line-iterator-core', '1.0.0', 'go')).toBe(true);
    expect(runnerJudgeSupports('file-line-iterator-core', '1.0.0', 'java')).toBe(false);
  });

  // Cross-repo coupling. pad-api's certifiedRunnerLanguages
  // (internal/domains/learning/learning/run_attestation_v2.go) is the accept-list for both
  // POST /api/learning/run-challenges and the signed result claim, and it is a
  // hand-maintained copy of this set. It used to also name javascript,
  // typescript, cpp and rust — languages nothing here has ever certified — so
  // a challenge could be minted that no judge could redeem.
  //
  // Adding a language to the judge bundle makes this fail. That is the point:
  // widen certifiedRunnerLanguages in the same change, then update this list.
  it('certifies exactly the languages pad-api accepts', () => {
    const languages = new Set<string>();
    for (const entry of Object.values(TRUSTED_JUDGE_SUPPORT)) {
      for (const language of entry.languages) languages.add(language);
    }
    expect([...languages].sort()).toEqual(['go', 'java', 'python']);
  });
});

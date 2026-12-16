import { createHash } from 'node:crypto';

// Inline sample cases keep readiness tests independent of the private judge corpus.
const bundle = {
  schema_version: 1,
  policy: 'canonical-v2',
  problems: {
    'two-sum': {
      problem_id: 'two-sum',
      plugin_id: 'prep-arrays-two-sum',
      content_version: '1.2.0',
      policy: 'canonical-v2',
      languages: ['go', 'python'],
      cases: [
        {
          id: 'sample',
          input: { nums: [2, 7], target: 9 },
          comparator: { kind: 'exact', expected: [0, 1] },
          visibility: 'public',
        },
        {
          id: 'held-out-scale',
          input: { nums: [3, 4, 8], target: 12 },
          comparator: { kind: 'unordered', expected: [1, 2] },
          visibility: 'hidden',
        },
      ],
    },
  },
};
const bundleDigest = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
export const judgeArtifacts = {
  bundle,
  bundleDigest,
  judgeBundleDigest: 'c'.repeat(64),
  support: {
    schema_version: 1,
    plan_digest: 'a'.repeat(64),
    judge_bundle_sha256: bundleDigest,
    problems: {
      'two-sum': { content_version: '1.2.0', languages: ['go'] },
      'catalog-only': { content_version: '1', languages: [] },
    },
  },
  harness: {},
};

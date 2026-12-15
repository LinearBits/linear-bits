import { nativeLearnAppRoot } from '../lib/nativeLearnApp.mjs';

const AUTHORING_TEST =
  'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleDraftCheck.test.tsx';
const NATIVE_PARITY_TEST = 'src/surfaces/learning/learn/mobile/deck/nativeImageQuizExport.test.ts';
const NATIVE_RECALL_PARITY_TEST = 'src/content/dojo/problem/nativeRecallDojoExport.test.ts';

export function resolveVitestAuditScope(padRoot, env = process.env) {
  const nativeRoot = nativeLearnAppRoot(padRoot, env);
  return {
    excludedTests: [
      AUTHORING_TEST,
      ...(nativeRoot ? [] : [NATIVE_PARITY_TEST, NATIVE_RECALL_PARITY_TEST]),
    ],
    diagnostics: [
      'test:audit:vitest scope: Scribble draft authoring is opt-in and is not selected.',
      nativeRoot
        ? 'test:audit:vitest scope: native image-quiz and Recall Dojo parity are selected from the native Learn checkout.'
        : 'test:audit:vitest scope: optional native Learn checkout absent; native image-quiz and Recall Dojo parity are not selected and this run provides no native parity evidence. Set LINEARBITS_MOBILE_LEARN_ROOT to require a checkout.',
    ],
  };
}

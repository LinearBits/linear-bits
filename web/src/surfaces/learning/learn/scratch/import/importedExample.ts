import type { ScratchExample } from '@/store/persistence/multiScratchStore';
import type { DetectedTestCase } from './detectTestCases';

/**
 * One detected case as a console example: JSON arguments keyed by the detected
 * parameter names when they line up, otherwise positional. One argument is
 * passed bare, which is how the shared harness reads a single parameter.
 */
export function importedExample(
  testCase: DetectedTestCase,
  paramNames: readonly string[],
): ScratchExample {
  const args = testCase.args;
  const value =
    paramNames.length === args.length && args.length > 1
      ? Object.fromEntries(paramNames.map((name, index) => [name, args[index]]))
      : args.length === 1
        ? args[0]
        : args;
  let input: string;
  try {
    input = JSON.stringify(value) ?? 'null';
  } catch {
    input = 'null';
  }
  const expected = testCase.rawOutput || JSON.stringify(testCase.expected);
  return {
    id: testCase.id,
    label: testCase.name,
    input,
    ...(expected ? { expected } : {}),
  };
}

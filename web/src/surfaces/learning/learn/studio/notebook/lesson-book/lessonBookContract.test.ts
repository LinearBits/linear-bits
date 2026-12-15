import { describe, expect, it } from 'vitest';
import type { DoodleScene, DoodleStep, PackLessonBook } from '@linearbits/sdk/plugin';
import type { SpecScene, SpecStep } from '../scribble/spec/scribbleSpec';
import type { NotebookLessonContent } from '../notebookLessonContent';

/*
 * The SDK's doodle types are a copy of the engine's, so a pack that
 * type-checks against the SDK renders here. These assignments fail to compile
 * the moment either side drifts.
 */
const sdkStep = (step: DoodleStep): SpecStep => step;
const engineStep = (step: SpecStep): DoodleStep => step;
const sdkScene = (scene: DoodleScene): SpecScene => scene;
const engineScene = (scene: SpecScene): DoodleScene => scene;
type BookQuiz = NonNullable<PackLessonBook['quiz']>[number];
const quizFits = (
  question: BookQuiz,
): NonNullable<NotebookLessonContent['quiz']>['questions'][number] => ({
  ...question,
  choices: [...question.choices],
});

describe('lesson book contract', () => {
  it('keeps the SDK doodle types identical to the doodle engine', () => {
    expect([sdkStep, engineStep, sdkScene, engineScene, quizFits]).toHaveLength(5);
  });
});

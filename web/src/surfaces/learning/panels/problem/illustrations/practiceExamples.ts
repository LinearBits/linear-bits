import { javaExamples } from './javaExamples';
import { goExamples } from './goExamples';
import { mathExamples } from './mathExamples';
import { pythonExamples } from './pythonExamples';
import type { PracticeExample } from './practiceExample';

const languages = {
  go: goExamples,
  java: javaExamples,
  math: mathExamples,
  python: pythonExamples,
};

export function practiceExampleFor(id: string): PracticeExample | undefined {
  const match = /^ext-(go|java|math|python)-(.+)$/.exec(id);
  if (!match) return undefined;
  const examples = languages[match[1] as keyof typeof languages];
  const slug = match[2];
  return slug && Object.hasOwn(examples, slug) ? examples[slug] : undefined;
}

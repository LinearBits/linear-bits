import type { QuizQuestion } from '@linear-anim/runtime';
import { quizChoices } from '../quizChoices.ts';
import { WORKED_PREP_BRIEFS } from './workedPracticeBriefs.generated.ts';

type WorkedBrief = {
  id: string;
  title: string;
  course: string;
  pattern: string;
  recipe: string;
  explain: string;
  cases: readonly { input: string; output: string; note: string }[];
};

const briefs: readonly WorkedBrief[] = WORKED_PREP_BRIEFS;
const byId = new Map(briefs.map((brief) => [brief.id, brief]));

function tokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/memo(?:ization|ized)?/g, 'memo')
      .replace(/pathfinding/g, 'path')
      .split(/[^a-z0-9]+/)
      .filter((part) => part.length > 2),
  );
}

function relatedChoices(brief: WorkedBrief, field: 'pattern' | 'recipe'): [string, string, string] {
  const targetWords = tokens(brief[field]);
  const candidates = briefs
    .filter((other) => other.id !== brief.id && other[field] !== brief[field])
    .map((other) => {
      const overlap = [...tokens(other[field])].filter((word) => targetWords.has(word)).length;
      return { other, sameCourse: other.course === brief.course, overlap };
    })
    .sort(
      (a, b) =>
        Number(b.sameCourse) - Number(a.sameCourse) ||
        a.overlap - b.overlap ||
        a.other.id.localeCompare(b.other.id),
    );
  const choices = [...new Set(candidates.map(({ other }) => other[field]))].slice(0, 3);
  if (choices.length !== 3) throw new Error(`Not enough related ${field} choices for ${brief.id}`);
  return [choices[0]!, choices[1]!, choices[2]!];
}

function resultChoices(output: string, otherOutput: string): string[] {
  const candidates = [otherOutput];
  if (output.startsWith('[')) {
    try {
      const array = JSON.parse(output);
      if (Array.isArray(array)) {
        candidates.push(JSON.stringify(array.slice(0, -1)));
        if (array.length) candidates.push(JSON.stringify([...array, array[0]]));
      }
    } catch {}
  }
  const quoted = /^"([^"]*)"$/.exec(output);
  if (quoted) {
    const value = quoted[1]!;
    candidates.push(JSON.stringify(value.slice(0, -1)));
    candidates.push(JSON.stringify(value ? `${value}x` : 'a'));
  }
  if (output === 'true' || output === 'false') {
    candidates.push(output === 'true' ? 'false' : 'true');
  }
  if (output.includes(' → ')) {
    const names = output.split(' → ');
    if (names.length >= 3) {
      candidates.push(
        [...names.slice(0, -2), names[names.length - 1]!, names[names.length - 2]!].join(' → '),
      );
      candidates.push(names.slice(0, -1).join(' → '));
    }
  }
  const numeric = /-?\d+(?:\.\d+)?/.exec(output);
  if (numeric && !/^\d+ is\b/i.test(output)) {
    const value = Number(numeric[0]);
    for (const offset of [1, -1, 2, -2]) {
      candidates.push(output.replace(numeric[0], String(value + offset)));
    }
  }
  const distinct = [...new Set(candidates.map((choice) => choice.trim()))].filter(
    (choice) => choice && choice !== output.trim(),
  );
  if (distinct.length < 1) throw new Error(`No result alternative for ${output}`);
  return distinct.slice(0, 3);
}

function inputWithoutAnswer(id: string, input: string, output: string): string {
  const arrow = /\s*(?:→|->)\s*([^\n]+)\s*$/.exec(input);
  if (arrow) {
    const suffix = arrow[1]!.trim();
    if (id === 'prep-arrays-two-sum' || id === 'prep-strings-shortest-subarray-contains-all') {
      return `${input.slice(0, arrow.index).trim()}, target=${suffix}`;
    }
    return input.slice(0, arrow.index).trim();
  }
  const symmetry = /\s+(not symmetric|symmetric)\s*$/i.exec(input);
  if (symmetry && output.toLowerCase() === symmetry[1]!.toLowerCase()) {
    return input.slice(0, symmetry.index).trim();
  }
  return input.replace(/\s+\((?:not power of two|power of two|none|odd)\)\s*$/i, '').trim();
}

export function workedPrepPracticeQuiz(id: string): QuizQuestion[] {
  const brief = byId.get(id);
  if (!brief) throw new Error(`No worked practice brief for ${id}`);
  const [first, second] = brief.cases;
  if (!first || !second) throw new Error(`Two worked cases required for ${id}`);
  return [
    {
      id: 'worked-example-1',
      difficulty: 'Easy',
      prompt: `What result does this ${brief.title} input produce?`,
      promptCode: inputWithoutAnswer(id, first.input, first.output),
      language: 'text',
      choices: quizChoices(id, 0, first.output, resultChoices(first.output, second.output)),
      explain: first.note,
    },
    {
      id: 'worked-approach',
      difficulty: 'Easy',
      prompt: `Which approach does the ${brief.title} walkthrough use?`,
      choices: quizChoices(id, 1, brief.pattern, relatedChoices(brief, 'pattern')),
      explain: brief.recipe,
    },
    {
      id: 'worked-example-2',
      difficulty: 'Medium',
      prompt: `What result does the second ${brief.title} input produce?`,
      promptCode: inputWithoutAnswer(id, second.input, second.output),
      language: 'text',
      choices: quizChoices(id, 2, second.output, resultChoices(second.output, first.output)),
      explain: second.note,
    },
    {
      id: 'worked-core',
      difficulty: 'Hard',
      prompt: `Which core step does the ${brief.title} walkthrough use?`,
      choices: quizChoices(id, 3, brief.recipe, relatedChoices(brief, 'recipe')),
      explain: brief.explain,
    },
  ];
}

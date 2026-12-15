import type { DoodleStep, DoodleTone, PackLessonBook, PackLessonComicPanel } from './lessonBook.js';
import type { PackLesson } from './packCurriculum.js';

export interface LessonFigure {
  definition?: { keyword: string; examples: readonly string[] };
  anatomy?: {
    caption: string;
    lines: readonly { code: string; note?: string; tone?: DoodleTone }[];
  };
  comic?: { panels: readonly PackLessonComicPanel[] };
}

/** Shorten code or output to `length` characters; a cut token still reads as code. */
function clipCode(text: string, length: number): string {
  const flat = text.trim().replace(/\s+/g, ' ');
  return flat.length <= length ? flat : `${flat.slice(0, length - 1).trimEnd()}…`;
}

/** Shorten prose to `length` characters at a word boundary, never leaving half a code span. */
function clip(text: string, length: number): string {
  const flat = text.trim().replace(/\s+/g, ' ');
  if (flat.length <= length) return flat;
  let head = flat.slice(0, length - 1);
  const space = head.lastIndexOf(' ');
  if (space >= length * 0.6) head = head.slice(0, space);
  if ((head.match(/`/g) ?? []).length % 2) head = head.slice(0, head.lastIndexOf('`'));
  return `${head.replace(/[\s,;:(–—-]+$/, '')}…`;
}

function consoleLines(text: string): string[] {
  return text
    .trim()
    .split('\n')
    .slice(0, 3)
    .map((line) => clipCode(line, 20));
}

export function courseLessonDoodles(
  lesson: PackLesson,
  figure: LessonFigure | undefined,
): NonNullable<PackLessonBook['doodles']> {
  const lab = lesson.blocks.find((block) => block.kind === 'code' && block.run);
  const [first, second] = figure?.comic?.panels ?? [];
  const { definition, anatomy } = figure ?? {};
  if (lab?.kind !== 'code' || !lab.run || !definition || !anatomy || !first || !second) {
    throw new Error(`Lesson ${lesson.id} is missing its lab or notebook figures`);
  }
  const annotated = anatomy.lines.filter((line) => line.note).slice(0, 2);
  if (annotated.length < 2) throw new Error(`Lesson ${lesson.id} needs two annotated examples`);
  const steps: DoodleStep[] = [
    {
      id: 'concept',
      label: 'Concept',
      title: 'Recognize the pattern',
      tone: 'blue',
      body: [clip(lesson.summary || anatomy.caption, 240)],
      scene: {
        kind: 'cards',
        cards: [
          { title: 'Concept', tone: 'blue', lines: [clip(definition.keyword, 20)] },
          {
            title: 'Examples',
            tone: 'green',
            lines: definition.examples.slice(0, 3).map((example) => clipCode(example, 20)),
          },
        ],
      },
    },
    {
      id: 'anatomy',
      label: 'Anatomy',
      title: 'Read the important lines',
      tone: 'pink',
      body: annotated.map(({ note }) => clip(note ?? '', 240)),
      scene: {
        kind: 'cards',
        cards: annotated.map(({ code, note, tone }, index) => ({
          title: `Line ${index + 1}`,
          lines: [clipCode(code, 20), clip(note ?? '', 20)],
          tone: tone ?? 'pink',
        })),
      },
    },
    {
      id: 'contrast',
      label: 'Compare',
      title: 'Compare the two examples',
      tone: 'orange',
      body: [clip(first.bubble, 240), clip(second.bubble, 240)],
      scene: {
        kind: 'cards',
        cards: [
          {
            title: 'First example',
            lines: [clipCode(first.code, 20), clipCode(first.output, 20)],
            tone: 'teal',
          },
          {
            title: 'Second example',
            lines: [clipCode(second.code, 20), clipCode(second.output, 20)],
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'predict',
      label: 'Predict',
      title: 'Predict the lab output',
      tone: 'purple',
      body: [clip(lab.run.challenge || anatomy.caption, 240)],
      scene: {
        kind: 'cards',
        cards: [
          {
            title: 'Input',
            lines: consoleLines(lab.run.stdin ?? 'Built into the lab'),
            tone: 'purple',
          },
          {
            title: 'Expected output',
            lines: consoleLines(lab.run.expectedStdout ?? 'No output'),
            tone: 'green',
          },
        ],
      },
    },
    {
      id: 'lab',
      label: 'Code',
      title: 'Read the complete lab',
      tone: 'green',
      body: ['Find the pattern from the earlier steps in the runnable program.'],
      scene: { kind: 'code', code: lab.code, notes: [], cost: { time: '', space: '' } },
    },
  ];
  return { title: clip(lesson.title, 40), kicker: clip(anatomy.caption, 80), steps };
}

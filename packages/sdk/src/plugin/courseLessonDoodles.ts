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

// A 2-card CardsScene fits 280px per card (32px horizontal padding, 15px * 0.56em
// estimated width in scribbleSpecRuleHelpers.ts → 29 chars max) across up to 3 lines.
const CARD_LINE_LIMIT = 29;
const CARD_MAX_LINES = 3;

function wrapCardLine(line: string, limit: number): string[] {
  const flat = line.trim().replace(/\s+/g, ' ');
  if (flat.length <= limit) return [flat];
  const parts: string[] = [];
  let rest = flat;
  const minBreak = Math.floor(limit * 0.4);
  while (rest.length > limit) {
    let outerSpace = -1;
    let anySpace = -1;
    let parenDepth = 0;
    for (let i = 0; i <= limit; i += 1) {
      const ch = rest[i];
      if (ch === '(') parenDepth += 1;
      else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
      else if (ch === ' ') {
        anySpace = i;
        if (parenDepth === 0) outerSpace = i;
      }
    }
    const cut = outerSpace >= minBreak ? outerSpace : anySpace >= minBreak ? anySpace : -1;
    if (cut !== -1) {
      parts.push(rest.slice(0, cut).trimEnd());
      rest = rest.slice(cut + 1).trimStart();
    } else {
      parts.push(rest.slice(0, limit));
      rest = rest.slice(limit);
    }
  }
  if (rest) parts.push(rest);
  return parts;
}

function appendEllipsis(line: string, limit: number): string {
  return line.length >= limit ? `${line.slice(0, limit - 1).trimEnd()}…` : `${line}…`;
}

function wrapTextBlock(text: string, limit: number): string[] {
  const rawLines = text
    .trim()
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  if (!rawLines.length) return [''];
  return rawLines.flatMap((line) => wrapCardLine(line, limit));
}

function fitTextInSlots(text: string, maxSlots: number, isCode: boolean): string[] {
  const wrapped = wrapTextBlock(text, CARD_LINE_LIMIT);
  if (wrapped.length <= maxSlots) return wrapped;
  const shown = wrapped.slice(0, maxSlots);
  const remaining = wrapped.slice(maxSlots - 1).join(' ');
  const clipFn = isCode ? clipCode : clip;
  shown[maxSlots - 1] =
    remaining.length > CARD_LINE_LIMIT
      ? clipFn(remaining, CARD_LINE_LIMIT)
      : appendEllipsis(shown[maxSlots - 1]!, CARD_LINE_LIMIT);
  return shown;
}

/** Fit two labeled items (e.g. code + note, or code + output) into a 3-line card. */
function fitCardPair(
  primary: string,
  secondary: string,
  { primaryIsCode, secondaryIsCode }: { primaryIsCode: boolean; secondaryIsCode: boolean },
): string[] {
  const pWrapped = wrapTextBlock(primary, CARD_LINE_LIMIT);
  const sWrapped = wrapTextBlock(secondary, CARD_LINE_LIMIT);
  if (pWrapped.length + sWrapped.length <= CARD_MAX_LINES) {
    return [...pWrapped, ...sWrapped];
  }
  if (sWrapped.length === 1) {
    return [...fitTextInSlots(primary, CARD_MAX_LINES - 1, primaryIsCode), sWrapped[0]!];
  }
  if (pWrapped.length === 1) {
    return [pWrapped[0]!, ...fitTextInSlots(secondary, CARD_MAX_LINES - 1, secondaryIsCode)];
  }
  return [
    ...fitTextInSlots(primary, CARD_MAX_LINES - 1, primaryIsCode),
    ...fitTextInSlots(secondary, 1, secondaryIsCode),
  ];
}

function formatConceptExamples(examples: readonly string[]): string[] {
  const picked = examples.slice(0, CARD_MAX_LINES);
  if (picked.length < CARD_MAX_LINES) {
    const wrapped = picked.flatMap((example) => wrapCardLine(example, CARD_LINE_LIMIT));
    if (wrapped.length <= CARD_MAX_LINES) return wrapped;
  }
  return picked.map((example) => clipCode(example, CARD_LINE_LIMIT));
}

interface ConsolePreview {
  lines: string[];
  totalLines: number;
  truncated: boolean;
}

function formatConsolePreview(text: string): ConsolePreview {
  const rawLines = text
    .trim()
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '));
  const totalLines = rawLines.length;

  // Wrap 1- and 2-line outputs across the 3 card slots so complete outputs fit
  // verbatim instead of clipping early at 20 characters.
  if (totalLines < CARD_MAX_LINES) {
    const wrapped = rawLines.flatMap((line) => wrapCardLine(line, CARD_LINE_LIMIT));
    if (wrapped.length <= CARD_MAX_LINES) {
      return { lines: wrapped, totalLines, truncated: false };
    }
    if (totalLines === 1) {
      const shown = wrapped.slice(0, CARD_MAX_LINES);
      shown[CARD_MAX_LINES - 1] = appendEllipsis(shown[CARD_MAX_LINES - 1]!, CARD_LINE_LIMIT);
      return { lines: shown, totalLines, truncated: true };
    }
    // Keep both logical lines visible when two lines wrap past 3 visual slots.
    const [first, second] = rawLines as [string, string];
    const firstWrapped = wrapCardLine(first, CARD_LINE_LIMIT);
    const secondWrapped = wrapCardLine(second, CARD_LINE_LIMIT);
    if (firstWrapped.length === 1) {
      const tail = secondWrapped.slice(0, CARD_MAX_LINES - 1);
      tail[tail.length - 1] = appendEllipsis(tail[tail.length - 1]!, CARD_LINE_LIMIT);
      return { lines: [firstWrapped[0]!, ...tail], totalLines, truncated: true };
    }
    if (secondWrapped.length === 1) {
      const head = firstWrapped.slice(0, CARD_MAX_LINES - 1);
      head[head.length - 1] = appendEllipsis(head[head.length - 1]!, CARD_LINE_LIMIT);
      return { lines: [...head, secondWrapped[0]!], totalLines, truncated: true };
    }
    return {
      lines: [clipCode(first, CARD_LINE_LIMIT), clipCode(second, CARD_LINE_LIMIT)],
      totalLines,
      truncated: true,
    };
  }

  const shown = rawLines.slice(0, CARD_MAX_LINES);
  const clippedLines = shown.map((line) => clipCode(line, CARD_LINE_LIMIT));
  const anyClipped = shown.some((line, index) => clippedLines[index] !== line);
  return {
    lines: clippedLines,
    totalLines,
    truncated: totalLines > CARD_MAX_LINES || anyClipped,
  };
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
  const challenge = lab.run.challenge?.trim();
  const inputPreview = formatConsolePreview(lab.run.stdin?.trim() || 'Built into the lab');
  const outputPreview = formatConsolePreview(lab.run.expectedStdout?.trim() || 'No output');
  const predictBody = challenge
    ? [
        'Trace the **unchanged lab code** first and check your prediction against the [[green|baseline output]] shown here.',
        `**Try this after the baseline:** ${clip(challenge, 220)}`,
      ]
    : [clip(anatomy.caption, 240)];
  const predictFooter = outputPreview.truncated
    ? outputPreview.totalLines > CARD_MAX_LINES
      ? `Baseline lab prints ${outputPreview.totalLines} lines — run the lab to see all.`
      : 'Baseline output trimmed to fit — run the lab to see all.'
    : challenge
      ? 'Output of the unchanged baseline lab (before Try this).'
      : 'Output of the unchanged baseline lab code.';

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
          {
            title: 'Concept',
            tone: 'blue',
            lines: fitTextInSlots(definition.keyword, CARD_MAX_LINES, false),
          },
          {
            title: 'Examples',
            tone: 'green',
            lines: formatConceptExamples(definition.examples),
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
          lines: fitCardPair(code, note ?? '', { primaryIsCode: true, secondaryIsCode: false }),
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
            lines: fitCardPair(first.code, first.output, {
              primaryIsCode: true,
              secondaryIsCode: true,
            }),
            tone: 'teal',
          },
          {
            title: 'Second example',
            lines: fitCardPair(second.code, second.output, {
              primaryIsCode: true,
              secondaryIsCode: true,
            }),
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
      body: predictBody,
      scene: {
        kind: 'cards',
        cards: [
          {
            title: 'Baseline input',
            lines: inputPreview.lines,
            tone: 'purple',
          },
          {
            title: 'Baseline output',
            lines: outputPreview.lines,
            tone: 'green',
          },
        ],
        footer: predictFooter,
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

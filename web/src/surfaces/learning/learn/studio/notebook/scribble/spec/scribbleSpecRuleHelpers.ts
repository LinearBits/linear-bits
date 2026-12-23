import { countLabel } from '@/lib/utils/plural';
import {
  CODE_ROLES,
  ICON_NAMES,
  type ArrayScene,
  type CardsScene,
  type SpecBoardChip,
  type SpecCell,
  type SpecStrip,
  type StoryScene,
  type GrowthScene,
} from './scribbleSpec';

export const TONES = new Set([
  'pink',
  'blue',
  'orange',
  'green',
  'purple',
  'teal',
  'yellow',
  'red',
]);
export const INKS = new Set([...TONES, 'ink', 'faint']);
export const ICONS = new Set<string>(ICON_NAMES);
export const ROLES = new Set<string>(CODE_ROLES);

export const width = (text: string, size: number) => text.length * size * 0.56;

export function check(problems: string[], ok: boolean, message: string) {
  if (!ok) problems.push(message);
}

export function maxLen(problems: string[], where: string, text: string | undefined, max: number) {
  if (text !== undefined && text.length > max) {
    problems.push(`${where}: "${text}" is ${text.length} chars (max ${max})`);
  }
}

export function richTextProblems(problems: string[], where: string, text: string) {
  const markup = /\[\[([a-z]+)\|([^\]]+)\]\]/g;
  for (const match of text.matchAll(markup)) {
    check(problems, TONES.has(match[1]!), `${where}: unknown highlight tone "${match[1]}"`);
  }
  const stripped = text
    .replace(markup, '')
    .replace(/\*\*[^*]+\*\*/g, '')
    .replace(/`[^`\n]*`/g, '');
  check(
    problems,
    !/\[\[|\]\]|\*\*|`/.test(stripped),
    `${where}: broken markup in "${text}" (use [[tone|words]], **words** and \`code\`)`,
  );
}

export function cellProblems(problems: string[], where: string, value: SpecCell) {
  if (typeof value === 'string') maxLen(problems, where, value, 4);
  else check(problems, Number.isFinite(value), `${where}: ${value} is not a finite number`);
}

export function boardProblems(
  problems: string[],
  where: string,
  chips: SpecBoardChip[] | undefined,
  max: number,
) {
  if (!chips) return;
  check(problems, chips.length <= max, `${where}: ${chips.length} board chips (max ${max})`);
  let total = 0;
  for (const chip of chips) {
    maxLen(problems, `${where} board label`, chip.label, 12);
    maxLen(problems, `${where} board value`, chip.value, 20);
    if (chip.tone) check(problems, TONES.has(chip.tone), `${where}: board tone ${chip.tone}`);
    total += width(`${chip.label}: ${chip.value}`, 15) + 26 + 14;
  }
  check(
    problems,
    total <= 620,
    `${where}: board chips are too wide together (${Math.round(total)}px)`,
  );
}

export function stripProblems(problems: string[], where: string, strip: SpecStrip | undefined) {
  if (!strip) return;
  maxLen(problems, `${where} strip label`, strip.label, 8);
  check(problems, strip.items.length <= 8, `${where}: ${strip.items.length} strip items (max 8)`);
  strip.items.forEach((item) => maxLen(problems, `${where} strip item`, item, 4));
}

export function inRange(problems: string[], where: string, value: number, length: number) {
  check(
    problems,
    Number.isInteger(value) && value >= 0 && value < length,
    `${where}: index ${value} outside 0..${length - 1}`,
  );
}

export function storyProblems(problems: string[], where: string, scene: StoryScene) {
  const n = scene.props.length;
  check(problems, n >= 1 && n <= 5, `${where}: ${n} props (1–5)`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  maxLen(problems, `${where} footer`, scene.footer, 60);
  const slot = 584 / Math.max(1, n);
  scene.props.forEach((prop, i) => {
    check(problems, ICONS.has(prop.icon), `${where} prop ${i}: unknown icon "${prop.icon}"`);
    check(problems, TONES.has(prop.tone), `${where} prop ${i}: tone ${prop.tone}`);
    maxLen(problems, `${where} prop ${i} label`, prop.label, 16);
    maxLen(problems, `${where} prop ${i} sub`, prop.sub, 18);
    maxLen(problems, `${where} prop ${i} badge`, prop.badge, 6);
    check(
      problems,
      width(prop.label, 18) <= slot - 6,
      `${where} prop ${i}: label too wide for ${n} props`,
    );
    if (prop.sub) {
      check(
        problems,
        width(prop.sub, 15) <= slot - 6,
        `${where} prop ${i}: sub too wide for ${n} props`,
      );
    }
  });
  scene.arrows?.forEach((arrow, i) => {
    inRange(problems, `${where} arrow ${i} from`, arrow.from, n);
    inRange(problems, `${where} arrow ${i} to`, arrow.to, n);
    check(problems, arrow.from !== arrow.to, `${where} arrow ${i}: from === to`);
    maxLen(problems, `${where} arrow ${i} label`, arrow.label, 14);
    if (arrow.tone)
      check(problems, INKS.has(arrow.tone), `${where} arrow ${i}: tone ${arrow.tone}`);
  });
}

export function cardsProblems(problems: string[], where: string, scene: CardsScene) {
  const n = scene.cards.length;
  check(problems, n >= 2 && n <= 3, `${where}: ${n} cards (2–3)`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  maxLen(problems, `${where} footer`, scene.footer, 60);
  check(
    problems,
    scene.cards.filter((card) => card.wins).length <= 1,
    `${where}: more than one winning card`,
  );
  const w = (584 - 24 * (n - 1)) / n;
  scene.cards.forEach((card, i) => {
    const at = `${where} card ${i}`;
    check(problems, TONES.has(card.tone), `${at}: tone ${card.tone}`);
    if (card.icon) check(problems, ICONS.has(card.icon), `${at}: unknown icon "${card.icon}"`);
    maxLen(problems, `${at} title`, card.title, 16);
    maxLen(problems, `${at} value`, card.value, 12);
    check(problems, card.lines.length <= 3, `${at}: ${card.lines.length} lines (max 3)`);
    check(problems, width(card.title, 20) + 32 <= w, `${at}: title too wide for ${n} cards`);
    if (card.value)
      check(problems, width(card.value, 30) + 32 <= w, `${at}: value too wide for ${n} cards`);
    card.lines.forEach((line, k) => {
      maxLen(problems, `${at} line ${k}`, line, 30);
      check(
        problems,
        width(line, 15) + 32 <= w,
        `${at} line ${k}: "${line}" too wide for ${n} cards`,
      );
    });
  });
}

export function growthProblems(problems: string[], where: string, scene: GrowthScene) {
  const n = scene.rows.length;
  check(problems, n >= 2 && n <= 5, `${where}: ${n} rows (2–5)`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  maxLen(problems, `${where} footer`, scene.footer, 60);
  if (scene.icon) check(problems, ICONS.has(scene.icon), `${where}: unknown icon "${scene.icon}"`);
  const left = scene.icon ? 190 : 70;
  scene.rows.forEach((row, i) => {
    maxLen(problems, `${where} row ${i} left`, row.left, 14);
    maxLen(problems, `${where} row ${i} right`, row.right, 22);
    const size = 17 + i * (12 / Math.max(1, n - 1));
    check(
      problems,
      left + width(`${row.left} → ${row.right}`, size) <= 620,
      `${where} row ${i}: "${row.left} → ${row.right}" too wide at its size`,
    );
  });
}

export function arrayProblems(problems: string[], where: string, scene: ArrayScene) {
  const rows = scene.rows.length;
  check(problems, rows >= 1 && rows <= 3, `${where}: ${rows} rows (1–3)`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  const lengths = scene.rows.map((row) => row.values.length);
  scene.rows.forEach((row, r) => {
    maxLen(problems, `${where} row ${r} label`, row.label, 10);
    check(
      problems,
      row.values.length >= 1 && row.values.length <= (rows === 1 ? 14 : 12),
      `${where} row ${r}: ${row.values.length} boxes (1–${rows === 1 ? 14 : 12})`,
    );
    row.values.forEach((value, c) => cellProblems(problems, `${where} row ${r}[${c}]`, value));
  });
  const bars = scene.display === 'bars';
  if (bars) {
    check(problems, rows === 1, `${where}: bars take exactly one row`);
    for (const value of scene.rows[0]?.values ?? []) {
      check(
        problems,
        typeof value === 'number' && value >= 0,
        `${where}: bars need non-negative numbers`,
      );
    }
  }
  check(
    problems,
    scene.frames.length >= 1 && scene.frames.length <= 16,
    `${where}: ${scene.frames.length} frames (1–16)`,
  );
  scene.frames.forEach((frame, f) => {
    const at = `${where} frame ${f}`;
    maxLen(problems, `${at} hint`, frame.hint, 90);
    check(problems, frame.hint.length > 0, `${at}: empty hint`);
    if (frame.values) {
      check(
        problems,
        frame.values.length === rows,
        `${at}: values has ${countLabel(frame.values.length, 'row')}, scene has ${rows}`,
      );
      frame.values.forEach((row, r) => {
        check(
          problems,
          row.length === lengths[r],
          `${at}: values row ${r} has ${row.length} boxes, scene has ${lengths[r]}`,
        );
        row.forEach((value, c) => cellProblems(problems, `${at} values[${r}][${c}]`, value));
        if (bars) {
          row.forEach((value) =>
            check(
              problems,
              typeof value === 'number' && value >= 0,
              `${at}: bars need non-negative numbers`,
            ),
          );
        }
      });
    }
    const rowOf = (row: number | undefined) => {
      const r = row ?? 0;
      inRange(problems, `${at} row`, r, rows);
      return lengths[r] ?? 0;
    };
    frame.pointers?.forEach((pointer, i) => {
      const length = rowOf(pointer.row);
      check(
        problems,
        Number.isInteger(pointer.at) && pointer.at >= -1 && pointer.at <= length,
        `${at} pointer ${i}: index ${pointer.at} outside -1..${length} (one slot past either end)`,
      );
      maxLen(problems, `${at} pointer ${i} label`, pointer.label, 6);
      check(problems, TONES.has(pointer.tone), `${at} pointer ${i}: tone ${pointer.tone}`);
    });
    frame.marks?.forEach((mark, i) => {
      const length = rowOf(mark.row);
      inRange(problems, `${at} mark ${i} from`, mark.from, length);
      if (mark.to !== undefined) {
        inRange(problems, `${at} mark ${i} to`, mark.to, length);
        check(problems, mark.to >= mark.from, `${at} mark ${i}: to < from`);
      }
      check(problems, INKS.has(mark.tone), `${at} mark ${i}: tone ${mark.tone}`);
      if (mark.style === 'water') {
        check(problems, bars, `${at} mark ${i}: water marks need display: 'bars'`);
        check(problems, typeof mark.level === 'number', `${at} mark ${i}: water needs a level`);
      }
      if (mark.level !== undefined) {
        check(
          problems,
          bars && (mark.style === undefined || mark.style === 'fill' || mark.style === 'water'),
          `${at} mark ${i}: level only works on bars, with fill or water`,
        );
        check(problems, mark.level >= 0, `${at} mark ${i}: level must be ≥ 0`);
      }
    });
    frame.hops?.forEach((hop, i) => {
      const length = rowOf(hop.row);
      inRange(problems, `${at} hop ${i} from`, hop.from, length);
      inRange(problems, `${at} hop ${i} to`, hop.to, length);
      check(problems, hop.from !== hop.to, `${at} hop ${i}: from === to`);
      maxLen(problems, `${at} hop ${i} label`, hop.label, 14);
      check(problems, TONES.has(hop.tone), `${at} hop ${i}: tone ${hop.tone}`);
    });
    frame.links?.forEach((link, i) => {
      const [r1, c1] = link.from;
      const [r2, c2] = link.to;
      check(problems, !bars, `${at} link ${i}: links need display: 'cells'`);
      inRange(problems, `${at} link ${i} from row`, r1, rows);
      inRange(problems, `${at} link ${i} to row`, r2, rows);
      inRange(problems, `${at} link ${i} from`, c1, lengths[r1] ?? 0);
      inRange(problems, `${at} link ${i} to`, c2, lengths[r2] ?? 0);
      check(problems, r1 !== r2, `${at} link ${i}: same row — use a hop`);
      maxLen(problems, `${at} link ${i} label`, link.label, 10);
      check(problems, TONES.has(link.tone), `${at} link ${i}: tone ${link.tone}`);
    });
    if (frame.strip) check(problems, rows <= 2, `${at}: a strip needs ≤ 2 rows`);
    stripProblems(problems, at, frame.strip);
    boardProblems(problems, at, frame.board, frame.strip ? 3 : 4);
    maxLen(problems, `${at} say`, frame.say?.text, 64);
    if (frame.say?.tone)
      check(problems, INKS.has(frame.say.tone), `${at}: say tone ${frame.say.tone}`);
  });
}

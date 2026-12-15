import { countLabel } from '@/lib/utils/plural';
import { codeLines } from './SpecGraphAndCodeScenes';
import {
  CODE_ROLES,
  ICON_NAMES,
  type ArrayScene,
  type CardsScene,
  type GraphScene,
  type GridScene,
  type GrowthScene,
  type PlotScene,
  type SpecBoardChip,
  type SpecCell,
  type SpecScene,
  type SpecStep,
  type SpecStrip,
  type StoryScene,
} from './scribbleSpec';

/*
 * Layout rules every doodle scene and step must meet. Limits mirror the layout
 * maths in SpecScenes.tsx (text widths use the same 0.56em estimate), so a step
 * that passes here fits its sheet. Problem specs check them in
 * scribbleSpecs.test.ts; course-pack lesson doodles check them when the pack
 * catalog is built.
 */

const TONES = new Set(['pink', 'blue', 'orange', 'green', 'purple', 'teal', 'yellow', 'red']);
const INKS = new Set([...TONES, 'ink', 'faint']);
const ICONS = new Set<string>(ICON_NAMES);
const ROLES = new Set<string>(CODE_ROLES);

const width = (text: string, size: number) => text.length * size * 0.56;

export function check(problems: string[], ok: boolean, message: string) {
  if (!ok) problems.push(message);
}

export function maxLen(problems: string[], where: string, text: string | undefined, max: number) {
  if (text !== undefined && text.length > max) {
    problems.push(`${where}: "${text}" is ${text.length} chars (max ${max})`);
  }
}

function richTextProblems(problems: string[], where: string, text: string) {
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

function cellProblems(problems: string[], where: string, value: SpecCell) {
  if (typeof value === 'string') maxLen(problems, where, value, 4);
  else check(problems, Number.isFinite(value), `${where}: ${value} is not a finite number`);
}

function boardProblems(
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

function stripProblems(problems: string[], where: string, strip: SpecStrip | undefined) {
  if (!strip) return;
  maxLen(problems, `${where} strip label`, strip.label, 8);
  check(problems, strip.items.length <= 8, `${where}: ${strip.items.length} strip items (max 8)`);
  strip.items.forEach((item) => maxLen(problems, `${where} strip item`, item, 4));
}

function inRange(problems: string[], where: string, value: number, length: number) {
  check(
    problems,
    Number.isInteger(value) && value >= 0 && value < length,
    `${where}: index ${value} outside 0..${length - 1}`,
  );
}

function storyProblems(problems: string[], where: string, scene: StoryScene) {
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

function cardsProblems(problems: string[], where: string, scene: CardsScene) {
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

function growthProblems(problems: string[], where: string, scene: GrowthScene) {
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

function arrayProblems(problems: string[], where: string, scene: ArrayScene) {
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

function gridProblems(problems: string[], where: string, scene: GridScene) {
  const R = scene.cells.length;
  const C = scene.cells[0]?.length ?? 0;
  check(problems, R >= 1 && R <= 9, `${where}: ${R} rows (1–9)`);
  check(problems, C >= 1 && C <= 10, `${where}: ${C} columns (1–10)`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  scene.cells.forEach((row, r) => {
    check(problems, row.length === C, `${where}: row ${r} has ${row.length} cells, row 0 has ${C}`);
    row.forEach((value, c) => cellProblems(problems, `${where} cells[${r}][${c}]`, value));
  });
  if (scene.rowLabels)
    check(
      problems,
      scene.rowLabels.length === R,
      `${where}: ${scene.rowLabels.length} row labels for ${R} rows`,
    );
  if (scene.colLabels)
    check(
      problems,
      scene.colLabels.length === C,
      `${where}: ${scene.colLabels.length} col labels for ${C} cols`,
    );
  scene.rowLabels?.forEach((label) => maxLen(problems, `${where} row label`, label, 4));
  scene.colLabels?.forEach((label) => maxLen(problems, `${where} col label`, label, 4));
  scene.gaps?.cols?.forEach((gap) => inRange(problems, `${where} gap after col`, gap, C - 1));
  scene.gaps?.rows?.forEach((gap) => inRange(problems, `${where} gap after row`, gap, R - 1));
  const cell = (at: string, [r, c]: [number, number]) => {
    inRange(problems, `${at} row`, r, R);
    inRange(problems, `${at} col`, c, C);
  };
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
        frame.values.length === R,
        `${at}: values has ${countLabel(frame.values.length, 'row')}, grid has ${R}`,
      );
      frame.values.forEach((row, r) => {
        check(
          problems,
          row.length === C,
          `${at}: values row ${r} has ${row.length} cells, grid has ${C}`,
        );
        row.forEach((value, c) => cellProblems(problems, `${at} values[${r}][${c}]`, value));
      });
    }
    frame.marks?.forEach((mark, i) => {
      cell(`${at} mark ${i}`, [mark.r, mark.c]);
      if (mark.r2 !== undefined || mark.c2 !== undefined) {
        cell(`${at} mark ${i} end`, [mark.r2 ?? mark.r, mark.c2 ?? mark.c]);
        check(
          problems,
          (mark.r2 ?? mark.r) >= mark.r && (mark.c2 ?? mark.c) >= mark.c,
          `${at} mark ${i}: end before start`,
        );
      }
      check(problems, INKS.has(mark.tone), `${at} mark ${i}: tone ${mark.tone}`);
    });
    frame.arrows?.forEach((arrow, i) => {
      cell(`${at} arrow ${i} from`, arrow.from);
      cell(`${at} arrow ${i} to`, arrow.to);
      maxLen(problems, `${at} arrow ${i} label`, arrow.label, 10);
      check(problems, TONES.has(arrow.tone), `${at} arrow ${i}: tone ${arrow.tone}`);
    });
    frame.path?.cells.forEach((point, i) => cell(`${at} path ${i}`, point));
    stripProblems(problems, at, frame.strip);
    boardProblems(problems, at, frame.board, frame.strip ? 3 : 4);
    maxLen(problems, `${at} say`, frame.say?.text, 64);
  });
}

function graphProblems(problems: string[], where: string, scene: GraphScene) {
  const ids = scene.nodes.map((node) => node.id);
  const known = new Set(ids);
  check(
    problems,
    ids.length >= 2 && ids.length <= 12,
    `${where}: ${countLabel(ids.length, 'node')} (2–12)`,
  );
  check(problems, known.size === ids.length, `${where}: duplicate node ids`);
  maxLen(problems, `${where} headline`, scene.headline, 48);
  scene.nodes.forEach((node, i) => {
    maxLen(problems, `${where} node id`, node.id, 4);
    check(
      problems,
      node.x >= 0 && node.x <= 100 && node.y >= 0 && node.y <= 100,
      `${where}: node ${node.id} outside 0–100`,
    );
    scene.nodes.slice(i + 1).forEach((other) => {
      const dx = (node.x - other.x) * 5.4;
      const dy = (node.y - other.y) * 2.4;
      check(
        problems,
        Math.hypot(dx, dy) >= 52,
        `${where}: nodes ${node.id} and ${other.id} overlap — move them apart`,
      );
    });
  });
  const oneWay = (edge: GraphScene['edges'][number]) => !!(scene.directed || edge.directed);
  const keyOf = (edge: GraphScene['edges'][number]) =>
    oneWay(edge) ? `${edge.from}>${edge.to}` : [edge.from, edge.to].sort().join('~');
  const edges = new Set(scene.edges.map(keyOf));
  const marks = (from: string, to: string) =>
    edges.has(`${from}>${to}`) || edges.has([from, to].sort().join('~'));
  const marked = new Set(
    scene.frames.flatMap((frame) =>
      (frame.edges ?? []).flatMap((mark) => [
        `${mark.from}>${mark.to}`,
        [mark.from, mark.to].sort().join('~'),
      ]),
    ),
  );
  scene.edges.forEach((edge, i) => {
    if (edge.hidden) {
      check(
        problems,
        marked.has(keyOf(edge)),
        `${where}: hidden edge ${i} is never shown by a frame`,
      );
    }
  });
  scene.edges.forEach((edge, i) => {
    check(
      problems,
      known.has(edge.from) && known.has(edge.to),
      `${where}: edge ${i} uses an unknown node`,
    );
    check(problems, edge.from !== edge.to, `${where}: edge ${i} is a self-loop`);
    if (edge.weight !== undefined)
      maxLen(problems, `${where} edge ${i} weight`, String(edge.weight), 3);
  });
  check(
    problems,
    scene.frames.length >= 1 && scene.frames.length <= 16,
    `${where}: ${scene.frames.length} frames (1–16)`,
  );
  scene.frames.forEach((frame, f) => {
    const at = `${where} frame ${f}`;
    maxLen(problems, `${at} hint`, frame.hint, 90);
    check(problems, frame.hint.length > 0, `${at}: empty hint`);
    for (const id of Object.keys(frame.nodes ?? {}))
      check(problems, known.has(id), `${at}: state for unknown node ${id}`);
    for (const [id, tone] of Object.entries(frame.tones ?? {})) {
      check(problems, known.has(id), `${at}: tone for unknown node ${id}`);
      check(problems, TONES.has(tone), `${at}: node tone ${tone}`);
    }
    for (const [id, text] of Object.entries(frame.labels ?? {})) {
      check(problems, known.has(id), `${at}: label for unknown node ${id}`);
      maxLen(problems, `${at} label ${id}`, text, 4);
    }
    for (const [id, radius] of Object.entries(frame.halos ?? {})) {
      check(problems, known.has(id), `${at}: halo for unknown node ${id}`);
      check(problems, radius > 0 && radius <= 60, `${at}: halo ${id} radius ${radius} (0–60)`);
    }
    for (const [id, tag] of Object.entries(frame.tags ?? {})) {
      check(problems, known.has(id), `${at}: tag for unknown node ${id}`);
      maxLen(problems, `${at} tag ${id}`, tag, 5);
    }
    const hidden = new Set(frame.hide ?? []);
    for (const id of hidden) {
      check(problems, known.has(id), `${at}: hides unknown node ${id}`);
      const used = [frame.nodes, frame.tones, frame.tags, frame.labels, frame.halos].some(
        (map) => map !== undefined && Object.hasOwn(map, id),
      );
      check(problems, !used, `${at}: node ${id} is hidden but this frame also styles it`);
    }
    check(problems, hidden.size < ids.length, `${at}: every node is hidden`);
    frame.edges?.forEach((mark, i) => {
      check(
        problems,
        marks(mark.from, mark.to),
        `${at} edge mark ${i}: ${mark.from}-${mark.to} is not an edge`,
      );
      check(
        problems,
        !hidden.has(mark.from) && !hidden.has(mark.to),
        `${at} edge mark ${i}: ${mark.from}-${mark.to} touches a hidden node`,
      );
      check(problems, INKS.has(mark.tone), `${at} edge mark ${i}: tone ${mark.tone}`);
    });
    stripProblems(problems, at, frame.strip);
    boardProblems(problems, at, frame.board, frame.strip ? 3 : 4);
    maxLen(problems, `${at} say`, frame.say?.text, 64);
  });
}

function plotProblems(problems: string[], where: string, scene: PlotScene) {
  maxLen(problems, `${where} headline`, scene.headline, 48);
  for (const [name, axis] of [
    ['x', scene.x],
    ['y', scene.y],
  ] as const) {
    check(
      problems,
      Number.isFinite(axis.min) && Number.isFinite(axis.max) && axis.min < axis.max,
      `${where}: ${name} axis needs a finite min below max`,
    );
    maxLen(problems, `${where} ${name} label`, axis.label, 6);
  }
  const n = scene.curves.length;
  check(problems, n >= 1 && n <= 4, `${where}: ${n} curves (1–4)`);
  const inPlane = (x: number, y: number) =>
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= scene.x.min &&
    x <= scene.x.max &&
    y >= scene.y.min &&
    y <= scene.y.max;
  scene.curves.forEach((curve, i) => {
    check(
      problems,
      curve.points.length >= 2 && curve.points.length <= 240,
      `${where} curve ${i}: ${curve.points.length} points (2–240)`,
    );
    check(problems, TONES.has(curve.tone), `${where} curve ${i}: tone ${curve.tone}`);
    maxLen(problems, `${where} curve ${i} label`, curve.label, 14);
    // A curve may run off the top or bottom (it is clipped there), never sideways.
    check(
      problems,
      curve.points.every(
        ([x, y]) =>
          Number.isFinite(x) && Number.isFinite(y) && x >= scene.x.min && x <= scene.x.max,
      ),
      `${where} curve ${i}: points must be finite and inside the x range`,
    );
  });
  const frames = scene.frames.length;
  check(problems, frames >= 1 && frames <= 16, `${where}: ${frames} frames (1–16)`);
  scene.frames.forEach((frame, f) => {
    const at = `${where} frame ${f + 1}`;
    maxLen(problems, `${at} hint`, frame.hint, 90);
    frame.show?.forEach((index) => inRange(problems, `${at} show`, index, n));
    frame.points?.forEach((point, i) => {
      check(
        problems,
        inPlane(point.x, point.y),
        `${at} point ${i}: (${point.x}, ${point.y}) is off the plot`,
      );
      check(problems, TONES.has(point.tone), `${at} point ${i}: tone ${point.tone}`);
      maxLen(problems, `${at} point ${i} label`, point.label, 12);
    });
    frame.segments?.forEach((segment, i) => {
      check(
        problems,
        inPlane(...segment.from) && inPlane(...segment.to),
        `${at} segment ${i}: an end is off the plot`,
      );
      check(problems, INKS.has(segment.tone), `${at} segment ${i}: tone ${segment.tone}`);
      maxLen(problems, `${at} segment ${i} label`, segment.label, 12);
    });
    const bars = frame.bars ?? [];
    check(problems, bars.length <= 48, `${at}: ${bars.length} bars (max 48)`);
    bars.forEach((bar, i) => {
      check(
        problems,
        bar.width > 0 && inPlane(bar.x, 0) && inPlane(bar.x + bar.width, bar.height),
        `${at} bar ${i}: off the plot or not wide`,
      );
      check(problems, TONES.has(bar.tone), `${at} bar ${i}: tone ${bar.tone}`);
    });
    if (frame.shade) {
      inRange(problems, `${at} shade curve`, frame.shade.curve, n);
      check(
        problems,
        frame.shade.from < frame.shade.to &&
          inPlane(frame.shade.from, 0) &&
          inPlane(frame.shade.to, 0),
        `${at} shade: from must be below to, both inside the x range`,
      );
      check(problems, TONES.has(frame.shade.tone), `${at} shade: tone ${frame.shade.tone}`);
    }
    boardProblems(problems, at, frame.board, 4);
    maxLen(problems, `${at} say`, frame.say?.text, 64);
  });
}

/**
 * The code a code step must show, and how to name it when it differs. `null`
 * skips the verbatim check.
 */
export interface ExpectedCode {
  text: string;
  /** e.g. "the catalog reference solution" */
  source: string;
}

function sceneProblems(
  problems: string[],
  where: string,
  scene: SpecScene,
  code: ExpectedCode | null,
) {
  switch (scene.kind) {
    case 'story':
      return storyProblems(problems, where, scene);
    case 'cards':
      return cardsProblems(problems, where, scene);
    case 'growth':
      return growthProblems(problems, where, scene);
    case 'array':
      return arrayProblems(problems, where, scene);
    case 'grid':
      return gridProblems(problems, where, scene);
    case 'graph':
      return graphProblems(problems, where, scene);
    case 'plot':
      return plotProblems(problems, where, scene);
    case 'code': {
      if (code) {
        check(
          problems,
          scene.code.trimEnd() === code.text.trimEnd(),
          `${where}: code is not ${code.source} verbatim`,
        );
      }
      const lines = codeLines(scene);
      scene.notes.forEach((note, i) => {
        maxLen(problems, `${where} note ${i}`, note.note, 48);
        check(problems, TONES.has(note.tone), `${where} note ${i}: tone ${note.tone}`);
        check(
          problems,
          lines.some((line) => line.note === note.note),
          `${where} note ${i}: "${note.match}" matches no free line of the code`,
        );
        if (note.role !== undefined) {
          check(problems, ROLES.has(note.role), `${where} note ${i}: role ${note.role}`);
        }
        if (note.why !== undefined) {
          maxLen(problems, `${where} note ${i} why`, note.why, 160);
          richTextProblems(problems, `${where} note ${i} why`, note.why);
        }
      });
      const roled = scene.notes.filter((note) => note.role !== undefined).length;
      check(
        problems,
        roled === 0 || roled === scene.notes.length,
        `${where}: set role on every note or on none (${roled}/${scene.notes.length})`,
      );
      const whys = scene.notes.filter((note) => note.why !== undefined).length;
      check(
        problems,
        whys === 0 || whys === scene.notes.length,
        `${where}: set why on every note or on none (${whys}/${scene.notes.length})`,
      );
      maxLen(problems, `${where} cost.time`, scene.cost.time, 60);
      maxLen(problems, `${where} cost.space`, scene.cost.space, 60);
      return undefined;
    }
  }
}

export function stepProblems(
  problems: string[],
  step: SpecStep,
  index: number,
  code: ExpectedCode | null,
) {
  const where = `step ${index + 1} (${step.id})`;
  check(problems, /^[a-z0-9]+(-[a-z0-9]+)*$/.test(step.id), `${where}: id must be kebab-case`);
  maxLen(problems, `${where} label`, step.label, 22);
  maxLen(problems, `${where} title`, step.title, 42);
  check(problems, TONES.has(step.tone), `${where}: tone ${step.tone}`);
  check(
    problems,
    step.body.length >= 1 && step.body.length <= 3,
    `${where}: ${step.body.length} paragraphs (1–3)`,
  );
  step.body.forEach((paragraph, i) => {
    maxLen(problems, `${where} paragraph ${i + 1}`, paragraph, 280);
    richTextProblems(problems, `${where} paragraph ${i + 1}`, paragraph);
  });
  if (step.note) {
    maxLen(problems, `${where} note`, step.note, 160);
    richTextProblems(problems, `${where} note`, step.note);
  }
  sceneProblems(problems, where, step.scene, code);
}

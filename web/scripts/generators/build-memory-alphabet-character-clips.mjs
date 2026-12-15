import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = new URL('../../src/surfaces/learning/learn/memory-alphabet/', import.meta.url);
const art = JSON.parse(readFileSync(new URL('pegSceneCastArt.json', root), 'utf8'));
const clips = {};

function simplify(points, tolerance = 0.7) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points.at(-1);
  const dx = bx - ax,
    dy = by - ay;
  let maximum = tolerance ** 2,
    split = -1;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const projection =
      dx || dy
        ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        : 0;
    const distance = (x - ax - projection * dx) ** 2 + (y - ay - projection * dy) ** 2;
    if (distance > maximum) {
      maximum = distance;
      split = i;
    }
  }
  return split < 0
    ? [points[0], points.at(-1)]
    : [
        ...simplify(points.slice(0, split + 1), tolerance).slice(0, -1),
        ...simplify(points.slice(split), tolerance),
      ];
}

for (const [name, source] of Object.entries(art)) {
  const [left, top, width, height] = source.viewBox.split(' ').map(Number);
  const { data, info } = await sharp(fileURLToPath(new URL(`assets/${name}.webp`, root)))
    .extract({ left, top, width, height })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const count = width * height;
  const background = new Uint8Array(count);
  const queue = new Int32Array(count);
  let begin = 0,
    end = 0;
  const isPaper = (p) => {
    const [r, g, b] = data.subarray(p * info.channels, p * info.channels + 3);
    if (name === 'tya') {
      const x = (p % width) + left,
        y = Math.floor(p / width) + top;
      // Her pale rubber toe touches the cream sheet and needs its own boundary.
      if (((x - 579) / 27) ** 2 + ((y - 540) / 11) ** 2 < 1) return false;
      return r > 177 && g > 166 && b > 147 && r - g < 19 && g - b < 24;
    }
    const neutral = r - g < 30 && g - b < 32 && r >= g - 8 && g >= b - 8;
    return (
      neutral &&
      ((r > 174 && g > 162 && b > 139) ||
        (p >= width * (height - 40) && r > 112 && g > 105 && b > 94))
    );
  };
  const visit = (p) => {
    if (!background[p] && isPaper(p)) {
      background[p] = 1;
      queue[end++] = p;
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (begin < end) {
    const p = queue[begin++],
      x = p % width;
    if (x) visit(p - 1);
    if (x + 1 < width) visit(p + 1);
    if (p >= width) visit(p - width);
    if (p + width < count) visit(p + width);
  }
  // Retain the figure, discarding disconnected sheet texture and neighboring poses.
  const visited = new Uint8Array(count);
  let largest = [];
  for (let p = 0; p < count; p++) {
    if (background[p] || visited[p]) continue;
    const component = [p];
    visited[p] = 1;
    for (let cursor = 0; cursor < component.length; cursor++) {
      const q = component[cursor],
        x = q % width;
      const candidates = [x ? q - 1 : -1, x + 1 < width ? q + 1 : -1, q - width, q + width];
      for (const next of candidates)
        if (next >= 0 && next < count && !background[next] && !visited[next]) {
          visited[next] = 1;
          component.push(next);
        }
    }
    if (component.length > largest.length) largest = component;
  }
  const mask = new Uint8Array(count);
  for (const p of largest) mask[p] = 1;
  const stride = width + 1;
  const edges = new Map();
  const edge = (x1, y1, x2, y2) => {
    const start = y1 * stride + x1,
      finish = y2 * stride + x2;
    const list = edges.get(start) ?? [];
    list.push(finish);
    edges.set(start, list);
  };
  for (const p of largest) {
    const x = p % width,
      y = Math.floor(p / width);
    if (!y || !mask[p - width]) edge(x, y, x + 1, y);
    if (x + 1 === width || !mask[p + 1]) edge(x + 1, y, x + 1, y + 1);
    if (y + 1 === height || !mask[p + width]) edge(x + 1, y + 1, x, y + 1);
    if (!x || !mask[p - 1]) edge(x, y + 1, x, y);
  }
  const paths = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    let current = start;
    const points = [];
    do {
      points.push([(current % stride) + left, Math.floor(current / stride) + top]);
      const remaining = edges.get(current);
      const next = remaining.pop();
      if (!remaining.length) edges.delete(current);
      current = next;
    } while (current !== start && current !== undefined);
    if (points.length < 10) continue;
    const halfway = Math.floor(points.length / 2);
    const outline = [
      ...simplify(points.slice(0, halfway + 1)).slice(0, -1),
      ...simplify([...points.slice(halfway), points[0]]),
    ];
    paths.push(`M${outline.map((point) => point.join(' ')).join('L')}Z`);
  }
  clips[name] = paths.join('');
  console.log(`${name}: ${largest.length} figure pixels, ${paths.length} contours`);
}

const output = `${JSON.stringify(clips, null, 2)}\n`;
const destination = new URL('pegSceneCharacterClips.json', root);
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== output)
    throw new Error('Character clips are out of date.');
} else writeFileSync(destination, output);

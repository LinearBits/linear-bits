// --- Canvas Scene Renderer ---
function scenePalette() {
  const dark = store.theme === 'dark' || (!store.theme && systemDark?.matches);
  return dark
    ? {
        pink: '#ff94c5',
        blue: '#91c5ff',
        orange: '#ffc083',
        green: '#66d2a0',
        purple: '#cbb0ff',
        teal: '#66d2ce',
        yellow: '#fbd26c',
        red: '#ff9294',
      }
    : {
        pink: '#a12664',
        blue: '#285fa1',
        orange: '#934607',
        green: '#06734d',
        purple: '#7344ae',
        teal: '#106865',
        yellow: '#795400',
        red: '#b03551',
      };
}

function draw(canvas) {
  const scene = JSON.parse(canvas.dataset.scene);
  const context = canvas.getContext('2d');
  if (!context) return;
  const frame = scene.frames[0] || {};
  const styles = getComputedStyle(canvas);
  const ink = styles.color || '#23252c';
  const bg = styles.backgroundColor || '#fffdf9';
  const { width, height } = canvas;
  const palette = scenePalette();
  const color = (tone) => palette[tone] ?? ink;
  context.clearRect(0, 0, width, height);
  context.font = '15px system-ui, sans-serif';
  context.lineWidth = 2;

  const text = (value, x, y, tone = ink) => {
    context.fillStyle = tone;
    context.fillText(String(value), x, y);
  };
  const line = (points, tone = ink, dashed = false, widthPx = 2) => {
    if (points.length < 2) return;
    context.beginPath();
    context.lineWidth = widthPx;
    context.setLineDash(dashed ? [6, 5] : []);
    context.strokeStyle = tone;
    for (const [index, [x, y]] of points.entries()) {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.setLineDash([]);
    context.lineWidth = 2;
  };
  const arrowHead = ([x1, y1], [x2, y2], tone = ink) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const r = 13;
    const tx = x2 - Math.cos(angle) * r;
    const ty = y2 - Math.sin(angle) * r;
    context.beginPath();
    context.fillStyle = tone;
    context.moveTo(tx, ty);
    context.lineTo(tx - 8 * Math.cos(angle - 0.45), ty - 8 * Math.sin(angle - 0.45));
    context.lineTo(tx - 8 * Math.cos(angle + 0.45), ty - 8 * Math.sin(angle + 0.45));
    context.closePath();
    context.fill();
  };
  const fill = (points, tone) => {
    if (points.length < 3) return;
    context.beginPath();
    points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.closePath();
    context.globalAlpha = 0.18;
    context.fillStyle = tone;
    context.fill();
    context.globalAlpha = 1;
  };
  const dot = ([x, y], tone, open, radius = 6) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.strokeStyle = tone;
    context.fillStyle = open ? bg : tone;
    context.fill();
    context.stroke();
  };

  if (scene.kind === 'plot') {
    drawPlotScene(scene, frame, { width, height, context, color, text, line, fill, dot });
    return;
  }
  if (scene.kind === 'graph') {
    drawGraphScene(scene, frame, { width, height, color, text, line, arrowHead, dot });
    return;
  }
  drawGridScene(scene, frame, { width, height, context, color, text });
}

function drawPlotScene(scene, frame, ctx) {
  const { width, height, context, color, text, line, fill, dot } = ctx;
  const x = (value) =>
    42 + ((value - scene.x.min) / (scene.x.max - scene.x.min || 1)) * (width - 88);
  const y = (value) =>
    height - 36 - ((value - scene.y.min) / (scene.y.max - scene.y.min || 1)) * (height - 72);
  const point = ([px, py]) => [x(px), y(py)];
  const axisX = Math.max(scene.x.min, Math.min(0, scene.x.max));
  const axisY = Math.max(scene.y.min, Math.min(0, scene.y.max));
  line([point([scene.x.min, axisY]), point([scene.x.max, axisY])]);
  line([point([axisX, scene.y.min]), point([axisX, scene.y.max])]);
  text(scene.x.label ?? 'x', x(scene.x.max) + 8, y(axisY) - 5);
  text(scene.y.label ?? 'y', x(axisX) + 6, y(scene.y.max) - 8);
  for (const value of [scene.x.min, scene.x.max]) text(value, x(value) - 6, height - 12);
  for (const value of [scene.y.min, scene.y.max]) text(value, 8, y(value) + 5);
  if (frame.shade) {
    const { curve, from, to, tone } = frame.shade;
    const points = scene.curves[curve]?.points.filter(([px]) => px >= from && px <= to) ?? [];
    fill([[from, 0], ...points, [to, 0]].map(point), color(tone));
  }
  for (const bar of frame.bars ?? []) {
    const points = [
      [bar.x, 0],
      [bar.x, bar.height],
      [bar.x + bar.width, bar.height],
      [bar.x + bar.width, 0],
    ];
    fill(points.map(point), color(bar.tone));
    line([...points, points[0]].map(point), color(bar.tone));
  }
  for (const index of frame.show ?? scene.curves.map((_, i) => i)) {
    const curve = scene.curves[index];
    if (!curve) continue;
    line(curve.points.map(point), color(curve.tone), curve.dashed, 2.5);
    if (curve.label && curve.points.length) {
      const [px, py] = point(curve.points.at(-1));
      text(
        curve.label,
        Math.min(px + 6, width - context.measureText(curve.label).width - 9),
        py - 10,
        color(curve.tone),
      );
    }
  }
  for (const segment of frame.segments ?? []) {
    line([segment.from, segment.to].map(point), color(segment.tone), segment.dashed);
    if (segment.label)
      text(segment.label, x(segment.to[0]) + 6, y(segment.to[1]) - 8, color(segment.tone));
  }
  for (const mark of frame.points ?? []) {
    dot([x(mark.x), y(mark.y)], color(mark.tone), mark.open, 5);
    if (mark.label) text(mark.label, x(mark.x) + 7, y(mark.y) - 8, color(mark.tone));
  }
}

function drawGraphScene(scene, frame, ctx) {
  const { width, height, color, text, line, arrowHead, dot } = ctx;
  const nodes = scene.nodes.map(({ id, x, y, label }) => [id, [x, y], label ?? id]);
  const px = nodes.map(([, [x]]) => x);
  const py = nodes.map(([, [, y]]) => y);
  const minX = Math.min(...px);
  const minY = Math.min(...py);
  const spreadX = Math.max(...px) - minX || 1;
  const spreadY = Math.max(...py) - minY || 1;
  const points = new Map(
    nodes.map(([id, [x, y]]) => [
      id,
      [58 + ((x - minX) / spreadX) * (width - 120), 46 + ((y - minY) / spreadY) * (height - 92)],
    ]),
  );
  const nodeMarks = new Map((frame.nodes ?? []).map((n) => [n.id, n]));
  const edgeMarks = frame.edges ?? [];

  for (const edge of scene.edges ?? []) {
    if (edge.hidden || !points.has(edge.from) || !points.has(edge.to)) continue;
    const active = edgeMarks.find((e) => e.from === edge.from && e.to === edge.to);
    const strokeTone = color(active?.tone ?? edge.tone);
    const p1 = points.get(edge.from);
    const p2 = points.get(edge.to);
    line([p1, p2], strokeTone, edge.dashed, active ? 3 : 2);
    if (scene.directed) arrowHead(p1, p2, strokeTone);
    if (edge.label) {
      text(edge.label, (p1[0] + p2[0]) / 2 + 4, (p1[1] + p2[1]) / 2 - 4, strokeTone);
    }
  }
  for (const [id, [x, y], label] of nodes) {
    const pos = points.get(id) ?? [x, y];
    const mark = nodeMarks.get(id);
    const nodeTone = color(mark?.tone ?? 'blue');
    dot(pos, nodeTone, !mark, 12);
    text(label, pos[0] + 15, pos[1] - 8, nodeTone);
    if (mark?.badge) text(`[${mark.badge}]`, pos[0] + 15, pos[1] + 10, nodeTone);
  }
}

function drawGridScene(scene, frame, ctx) {
  const { width, height, context, color, text } = ctx;
  const rows =
    scene.rows ??
    (scene.cells
      ? scene.cells.map((values, i) => ({ label: scene.rowLabels?.[i], values }))
      : [{ values: scene.values ?? [] }]);
  const grid = frame.values
    ? Array.isArray(frame.values[0])
      ? frame.values
      : [frame.values]
    : rows.map(({ values }) => values);
  const size = Math.min(
    58,
    (width - 128) / Math.max(...grid.map((row) => row.length), 1),
    (height - 36) / Math.max(grid.length, 1),
  );
  for (const [r, row] of grid.entries()) {
    const y = (height - size * grid.length) / 2 + r * size;
    if (rows[r]?.label) text(rows[r].label, 12, y + size / 2 + 5);
    for (const [c, cell] of row.entries()) {
      const x = 112 + c * size;
      const mark = (frame.marks ?? []).find(
        (entry) => (entry.row ?? entry.r ?? 0) === r && (entry.i ?? entry.c) === c,
      );
      if (mark?.tone) {
        context.globalAlpha = 0.16;
        context.fillStyle = color(mark.tone);
        context.fillRect(x + 2, y + 2, size - 5, size - 5);
        context.globalAlpha = 1;
      }
      context.strokeStyle = color(mark?.tone ?? 'blue');
      context.lineWidth = mark ? 2.5 : 1.5;
      context.strokeRect(x + 2, y + 2, size - 5, size - 5);
      context.lineWidth = 2;
      text(
        cell,
        x + Math.max(4, (size - context.measureText(String(cell)).width) / 2),
        y + size / 2 + 5,
      );
    }
  }
  for (const ptr of frame.pointers ?? []) {
    const r = ptr.row ?? 0;
    const c = ptr.i ?? ptr.index ?? 0;
    const x = 112 + c * size + size / 2 - 8;
    const y = (height - size * grid.length) / 2 + (r + 1) * size + 14;
    text(`↑${ptr.label ?? ''}`, x, Math.min(height - 6, y), color(ptr.tone ?? 'pink'));
  }
}

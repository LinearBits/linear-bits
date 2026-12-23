import { useState, type CSSProperties, type ReactNode } from 'react';
import { Hl, Scene } from '../ScribbleStepLayout';
import { Box, Check, Cross, Hand, Ink, Ring, Wash } from '../ScribbleDoodles';
import { arrowHead, roughEllipse, roughLine, roughRoundRect } from '../scribbleInk';
import { CODE_ROLE_LABEL, CodeRoleGlyph } from './CodeRoleGlyph';
import { Board, Headline, Say, Strip, textWidth, type FrameProps } from './SpecSceneChrome';
import type {
  CodeRole,
  CodeScene,
  GraphFrame,
  GraphScene,
  RichText,
  SpecTone,
} from './scribbleSpec';

/* ---- graph ---- */

const NODE_R = 20;

interface TagRect {
  x: number;
  y: number;
  w: number;
}

/**
 * Where each node's tag sits: up-right of the node unless that spot covers an
 * edge, another node or an earlier tag; then up-left, down-right, down-left,
 * whichever is clear (or least covered).
 */
function placeTags(
  tags: [string, string][],
  at: Map<string, { x: number; y: number }>,
  segments: [number, number, number, number][],
  done: Set<string>,
): Map<string, TagRect> {
  const placed = new Map<string, TagRect>();
  const hits = (r: TagRect, id: string) => {
    const x1 = r.x - 2;
    const y1 = r.y - 2;
    const x2 = r.x + r.w + 2;
    const y2 = r.y + 22;
    const inside = (px: number, py: number) => px > x1 && px < x2 && py > y1 && py < y2;
    let count = 0;
    for (const [ax, ay, bx, by] of segments) {
      for (let k = 0; k <= 16; k += 1) {
        if (inside(ax + ((bx - ax) * k) / 16, ay + ((by - ay) * k) / 16)) {
          count += 1;
          break;
        }
      }
    }
    for (const [other, p] of at) {
      if (other === id) continue;
      const cx = Math.max(x1, Math.min(p.x, x2));
      const cy = Math.max(y1, Math.min(p.y, y2));
      if (Math.hypot(p.x - cx, p.y - cy) < NODE_R + 2) count += 2;
    }
    for (const q of placed.values()) {
      if (r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + 20 && q.y < r.y + 20) count += 2;
    }
    if (r.x < 4 || r.x + r.w > 636 || r.y < 46 || r.y + 20 > 440) count += 4;
    return count;
  };
  for (const [id, text] of tags) {
    const p = at.get(id);
    if (!p) continue;
    const w = Math.max(22, textWidth(text, 13) + 12);
    const right = p.x + NODE_R - 2;
    const left = p.x - NODE_R + 2 - w;
    const up = p.y - NODE_R - 16;
    const down = p.y + NODE_R - 4;
    const spots: TagRect[] = [
      { x: right, y: up, w },
      { x: left, y: up, w },
      ...(done.has(id) ? [] : [{ x: right, y: down, w }]),
      { x: left, y: down, w },
    ];
    let best = spots[0]!;
    let fewest = Infinity;
    for (const spot of spots) {
      const count = hits(spot, id);
      if (count < fewest) {
        best = spot;
        fewest = count;
      }
      if (count === 0) break;
    }
    placed.set(id, best);
  }
  return placed;
}

export function GraphSceneView({
  scene,
  frame,
  tone,
  intro,
  label,
}: { scene: GraphScene } & FrameProps) {
  const data: GraphFrame = scene.frames[frame]!;
  const hidden = new Set(data.hide ?? []);
  const shown = (from: string, to: string) => !hidden.has(from) && !hidden.has(to);
  const nodes = scene.nodes.filter((node) => !hidden.has(node.id));
  const at = new Map(
    scene.nodes.map((node) => [
      node.id,
      { x: 50 + node.x * 5.4, y: (scene.headline ? 80 : 66) + node.y * 2.4 },
    ]),
  );
  const o = intro ? 1 : 0.05;
  const ends = (from: string, to: string) => {
    const a = at.get(from)!;
    const b = at.get(to)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    return {
      x1: a.x + ux * (NODE_R + 3),
      y1: a.y + uy * (NODE_R + 3),
      x2: b.x - ux * (NODE_R + 4),
      y2: b.y - uy * (NODE_R + 4),
      mx: (a.x + b.x) / 2 - uy * 11,
      my: (a.y + b.y) / 2 + ux * 11,
    };
  };
  const isDirected = (edge: GraphScene['edges'][number]) => !!(scene.directed || edge.directed);
  const marked = new Set((data.edges ?? []).map((mark) => `${mark.from}>${mark.to}`));
  const directed = new Set(
    scene.edges
      .filter(
        (edge) =>
          isDirected(edge) &&
          shown(edge.from, edge.to) &&
          (!edge.hidden || marked.has(`${edge.from}>${edge.to}`)),
      )
      .map((e) => `${e.from}>${e.to}`),
  );
  const edgeFor = (from: string, to: string) =>
    scene.edges.find((edge) => edge.from === from && edge.to === to) ??
    scene.edges.find((edge) => !isDirected(edge) && edge.from === to && edge.to === from);
  const geom = (from: string, to: string) => {
    const e = ends(from, to);
    const straight = { ...e, d: roughLine(e.x1, e.y1, e.x2, e.y2), hx: e.x1, hy: e.y1 };
    if (!directed.has(`${to}>${from}`)) {
      return { ...straight, cx: (e.x1 + e.x2) / 2, cy: (e.y1 + e.y2) / 2 };
    }
    const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1) || 1;
    const nx = -(e.y2 - e.y1) / len;
    const ny = (e.x2 - e.x1) / len;
    const qx = (e.x1 + e.x2) / 2 + nx * 22;
    const qy = (e.y1 + e.y2) / 2 + ny * 22;
    const cx = (e.x1 + 2 * qx + e.x2) / 4;
    const cy = (e.y1 + 2 * qy + e.y2) / 4;
    return {
      ...e,
      d: `M${e.x1} ${e.y1}Q${qx} ${qy} ${e.x2} ${e.y2}`,
      hx: qx,
      hy: qy,
      cx,
      cy,
      mx: cx + nx * 11,
      my: cy + ny * 11,
    };
  };
  const hasStrip = !!data.strip;
  const visible = new Map([...at].filter(([id]) => !hidden.has(id)));
  const segments = [
    ...scene.edges.filter((edge) => !edge.hidden).map((edge) => [edge.from, edge.to] as const),
    ...(data.edges ?? []).map((mark) => [mark.from, mark.to] as const),
  ]
    .filter(([from, to]) => at.has(from) && at.has(to) && shown(from, to))
    .map(([from, to]): [number, number, number, number] => {
      const e = geom(from, to);
      return [e.x1, e.y1, e.x2, e.y2];
    });
  const tagSpots = placeTags(
    Object.entries(data.tags ?? {}).filter(([id]) => !hidden.has(id)),
    visible,
    segments,
    new Set(Object.keys(data.nodes ?? {}).filter((id) => data.nodes?.[id] === 'done')),
  );
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.edges.map((edge, i) => {
        if (edge.hidden || !shown(edge.from, edge.to)) return null;
        const e = geom(edge.from, edge.to);
        const t = intro ? 0.2 + i * 0.05 : 0;
        return (
          <g key={`edge-${edge.from}-${edge.to}-${i}`}>
            <Ink d={e.d} width={1.8} tone="faint" delay={t} />
            {isDirected(edge) ? (
              <Ink
                d={arrowHead(e.x2, e.y2, e.hx, e.hy, 9)}
                width={1.8}
                tone="faint"
                delay={t + 0.3}
                dur={0.15}
              />
            ) : null}
            {edge.weight !== undefined ? (
              <g>
                <Wash
                  d={roughRoundRect(e.mx - 11, e.my - 10, 22, 18, 7)}
                  tone="card"
                  delay={t + 0.2}
                />
                <Hand x={e.mx} y={e.my + 4} size={13} anchor="middle" tone="ink" delay={t + 0.25}>
                  {edge.weight}
                </Hand>
              </g>
            ) : null}
          </g>
        );
      })}
      <g key={`edges-${frame}`}>
        {data.edges?.map((mark, i) => {
          if (!at.has(mark.from) || !at.has(mark.to) || !shown(mark.from, mark.to)) return null;
          const edge = edgeFor(mark.from, mark.to);
          const e = geom(mark.from, mark.to);
          return (
            <g key={i}>
              {edge?.hidden && edge.weight !== undefined ? (
                <g>
                  <Wash d={roughRoundRect(e.mx - 11, e.my - 10, 22, 18, 7)} tone="card" delay={o} />
                  <Hand x={e.mx} y={e.my + 4} size={13} anchor="middle" tone="ink" delay={o + 0.1}>
                    {edge.weight}
                  </Hand>
                </g>
              ) : null}
              <Ink
                d={e.d}
                tone={mark.tone}
                width={mark.style === 'bold' || mark.style === undefined ? 4 : 2.6}
                dashed={mark.style === 'dashed'}
                delay={o}
              />
              {edge && isDirected(edge) ? (
                <Ink
                  d={arrowHead(e.x2, e.y2, e.hx, e.hy, 10)}
                  tone={mark.tone}
                  width={3}
                  delay={o + 0.35}
                  dur={0.15}
                />
              ) : null}
              {mark.style === 'cross' ? (
                <Cross x={e.cx - 8} y={e.cy - 8} s={16} delay={o + 0.3} />
              ) : null}
            </g>
          );
        })}
      </g>
      {nodes.map((node, i) => {
        const p = at.get(node.id)!;
        const t = intro ? 0.4 + i * 0.07 : 0;
        return (
          <g key={`node-${node.id}`}>
            <Wash d={roughEllipse(p.x, p.y, NODE_R, NODE_R)} tone="card" delay={t} />
          </g>
        );
      })}
      <g key={`nodes-${frame}`}>
        {nodes.map((node) => {
          const p = at.get(node.id)!;
          const state = data.nodes?.[node.id];
          const fill = data.tones?.[node.id];
          const wash =
            fill ??
            (state === 'visited'
              ? 'green'
              : state === 'current' || state === 'done'
                ? tone
                : undefined);
          return (
            <g
              key={node.id}
              style={state === 'dim' ? ({ opacity: 0.35 } as CSSProperties) : undefined}
            >
              {wash ? (
                <Wash
                  d={roughEllipse(p.x, p.y, NODE_R - 1, NODE_R - 1)}
                  tone={wash}
                  opacity={state === 'visited' && !fill ? 0.22 : 0.34}
                  delay={o}
                />
              ) : null}
              {state === 'current' ? (
                <Ring
                  cx={p.x}
                  cy={p.y}
                  rx={NODE_R + 7}
                  ry={NODE_R + 7}
                  tone={fill ?? tone}
                  width={3}
                  delay={o}
                />
              ) : null}
              {state === 'frontier' ? (
                <Ink
                  d={roughEllipse(p.x, p.y, NODE_R + 6, NODE_R + 6)}
                  tone={fill ?? tone}
                  width={2.2}
                  dashed
                  delay={o}
                />
              ) : null}
              {state === 'done' ? (
                <Check x={p.x + NODE_R - 4} y={p.y + NODE_R - 10} s={14} delay={o + 0.2} />
              ) : null}
            </g>
          );
        })}
      </g>
      {nodes.map((node, i) => {
        const p = at.get(node.id)!;
        const t = intro ? 0.4 + i * 0.07 : 0;
        return (
          <g
            key={`node-ink-${node.id}`}
            style={
              data.nodes?.[node.id] === 'dim' ? ({ opacity: 0.35 } as CSSProperties) : undefined
            }
          >
            <Ink d={roughEllipse(p.x, p.y, NODE_R, NODE_R)} width={2.2} delay={t} />
            <Hand
              key={`label-${data.labels?.[node.id] ?? node.id}`}
              x={p.x}
              y={p.y + 6}
              size={(data.labels?.[node.id] ?? node.id).length > 2 ? 13 : 17}
              anchor="middle"
              delay={t + 0.15}
            >
              {data.labels?.[node.id] ?? node.id}
            </Hand>
          </g>
        );
      })}
      <g key={`over-${frame}`}>
        {Object.entries(data.halos ?? {}).map(([id, radius]) => {
          const p = at.get(id);
          if (!p || hidden.has(id)) return null;
          return (
            <Ink
              key={`halo-${id}`}
              d={roughEllipse(p.x, p.y, radius * 5.4, radius * 2.4)}
              tone={data.tones?.[id] ?? tone}
              width={1.8}
              dashed
              delay={o}
            />
          );
        })}
        {Object.entries(data.tags ?? {}).map(([id, text]) => {
          const spot = tagSpots.get(id);
          if (!spot) return null;
          const { x, y, w } = spot;
          return (
            <g key={`tag-${id}`}>
              <Wash d={roughRoundRect(x, y, w, 20, 8)} tone="card" delay={o} />
              <Box x={x} y={y} w={w} h={20} radius={8} width={1.6} tone={tone} delay={o} />
              <Hand x={x + w / 2} y={y + 15} size={13} anchor="middle" tone={tone} delay={o + 0.1}>
                {text}
              </Hand>
            </g>
          );
        })}
        {data.strip ? <Strip label={data.strip.label} items={data.strip.items} delay={o} /> : null}
        <Board chips={data.board} y={hasStrip ? 404 : 392} delay={o + 0.2} />
        <Say say={data.say} y={434} delay={o + 0.35} />
      </g>
    </Scene>
  );
}

const MARKUP = /(\[\[[a-z]+\|[^\]]+\]\]|\*\*[^*]+\*\*|`[^`\n]+`)/g;
const HIGHLIGHT = /(\[\[[a-z]+\|[^\]]+\]\])/g;
const CODE_SPAN = /(`[^`\n]+`)/g;

function highlights(text: string): ReactNode[] {
  return text.split(HIGHLIGHT).map((part, index) => {
    const hl = /^\[\[([a-z]+)\|([^\]]+)\]\]$/.exec(part);
    return hl ? (
      <Hl key={index} tone={hl[1] as SpecTone}>
        {hl[2]}
      </Hl>
    ) : (
      part
    );
  });
}

/** Inline code; a `[[tone|…]]` inside it still highlights. */
function codeSpan(source: string, key: number): ReactNode {
  return (
    <code key={key} className="sx-rich-code">
      {highlights(source)}
    </code>
  );
}

function codeSpans(text: string): ReactNode[] {
  return text
    .split(CODE_SPAN)
    .map((part, index) => (/^`[^`\n]+`$/.test(part) ? codeSpan(part.slice(1, -1), index) : part));
}

/** `[[tone|words]]` → highlighter, `**words**` → emphasis, `` `code` `` → inline code. */
export function richText(text: RichText): ReactNode[] {
  return text.split(MARKUP).map((part, index) => {
    const hl = /^\[\[([a-z]+)\|([^\]]+)\]\]$/.exec(part);
    if (hl) {
      return (
        <Hl key={index} tone={hl[1] as SpecTone}>
          {codeSpans(hl[2]!)}
        </Hl>
      );
    }
    const em = /^\*\*([^*]+)\*\*$/.exec(part);
    if (em) return <b key={index}>{codeSpans(em[1]!)}</b>;
    const code = /^`([^`\n]+)`$/.exec(part);
    return code ? codeSpan(code[1]!, index) : part;
  });
}

/* ---- code ---- */

export interface CodeLine {
  text: string;
  note?: string;
  tone?: SpecTone;
  role?: CodeRole;
  why?: RichText;
}

/** Pair each note with the first line that contains its `match`. */
export function codeLines(scene: CodeScene): CodeLine[] {
  const lines: CodeLine[] = scene.code
    .replace(/\n+$/, '')
    .split('\n')
    .map((text) => ({ text: text.replaceAll('\t', '  ') }));
  for (const note of scene.notes) {
    const line = lines.find(
      (entry) => !entry.note && entry.text.includes(note.match.replaceAll('\t', '  ')),
    );
    if (line) {
      line.note = note.note;
      line.tone = note.tone;
      if (note.role !== undefined) line.role = note.role;
      if (note.why !== undefined) line.why = note.why;
    }
  }
  return lines;
}

/** A line's note: its role glyph and words; with a `why`, a toggle that opens it. */
function CodeNoteLabel({
  line,
  open,
  onToggle,
}: {
  line: CodeLine;
  open: boolean;
  onToggle: () => void;
}) {
  const label = (
    <>
      {line.role ? (
        <CodeRoleGlyph role={line.role} className="sx-code__glyph" />
      ) : (
        <span aria-hidden="true">← </span>
      )}
      {line.role ? <span className="sx-code__sr">{CODE_ROLE_LABEL[line.role]}: </span> : null}
      {line.note}
    </>
  );
  if (!line.why) return <span className="sx-code__note">{label}</span>;
  return (
    <button
      tabIndex={0}
      type="button"
      className="sx-code__note sx-code__note--why"
      aria-expanded={open}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}

export function CodeSceneView({ scene }: { scene: CodeScene }) {
  const [openLine, setOpenLine] = useState<number | null>(null);
  const lines = codeLines(scene);
  return (
    <figure
      className="sx-code"
      aria-label={scene.notes.length ? 'Code with lines matched to the doodles' : 'Reference code'}
    >
      <svg
        className="sx-code__frame"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d={roughRoundRect(1.5, 1.5, 97, 97, 4)}
          pathLength={1}
          className="sx-ink"
          style={{ fill: 'none', stroke: 'var(--sx-ink)', strokeWidth: 1.6 }}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <ol className="sx-code__lines">
        {lines.map((line, index) => (
          <li
            key={`${index}:${line.text}`}
            className="sx-code__line"
            data-tone={line.tone}
            style={{ '--sx-i': Math.min(index, 24) } as CSSProperties}
          >
            <code>{line.text || ' '}</code>
            {line.note ? (
              <CodeNoteLabel
                line={line}
                open={openLine === index}
                onToggle={() => setOpenLine(openLine === index ? null : index)}
              />
            ) : null}
            {line.why && openLine === index ? (
              <span className="sx-code__why">{richText(line.why)}</span>
            ) : null}
          </li>
        ))}
      </ol>
      {scene.cost.time || scene.cost.space ? (
        <figcaption className="sx-code__cost">
          {scene.cost.time ? (
            <span>
              <b>Time:</b> {scene.cost.time}
            </span>
          ) : null}
          {scene.cost.space ? (
            <span>
              <b>Space:</b> {scene.cost.space}
            </span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * Cat jigsaw geometry + artwork for the experimental puzzle canvas.
 *
 * The full cat scene is a fixed IMG_W×IMG_H SVG. Each piece renders the whole
 * scene clipped to its jigsaw outline, using a viewBox window centred on its
 * grid cell — so piece paths and art share one absolute coordinate space and
 * no per-piece offset math is needed.
 */

/** Scene size — every puzzle (cat art or uploaded photo) is mapped onto this rect. */
export const IMG_W = 480;
export const IMG_H = 360;

export const pieceId = (row: number, col: number): string => `piece-${row}-${col}`;

/** Derived measurements for an rows×cols cut of the scene. */
export interface JigsawGeometry {
  rows: number;
  cols: number;
  cellW: number;
  cellH: number;
  /** Semicircular jigsaw tab radius. */
  tabR: number;
  /** Padding around a cell so protruding tabs stay inside the piece SVG. */
  pad: number;
  pieceW: number;
  pieceH: number;
  /** Max distance (px, per axis) at which two neighbouring pieces snap together. */
  snapDist: number;
  count: number;
}

export function makeGeometry(rows: number, cols: number): JigsawGeometry {
  const cellW = IMG_W / cols;
  const cellH = IMG_H / rows;
  const tabR = Math.round(Math.min(cellW, cellH) * 0.16);
  const pad = tabR + 8;
  return {
    rows,
    cols,
    cellW,
    cellH,
    tabR,
    pad,
    pieceW: cellW + pad * 2,
    pieceH: cellH + pad * 2,
    snapDist: Math.max(18, Math.round(Math.min(cellW, cellH) * 0.22)),
    count: rows * cols,
  };
}

/** Tab direction for the horizontal boundary above `row` (+1 bump south, -1 north). */
const hSign = (row: number, col: number): 1 | -1 => ((row * 5 + col * 3) % 2 === 0 ? 1 : -1);
/** Tab direction for the vertical boundary left of `col` (+1 bump east, -1 west). */
const vSign = (row: number, col: number): 1 | -1 => ((row * 7 + col * 11) % 2 === 0 ? -1 : 1);

/**
 * One axis-aligned jigsaw edge from (x0,y0) to (x1,y1). `side` is the bump
 * direction in absolute terms (0 flat, +1 south/east, -1 north/west), so the
 * two pieces sharing a boundary trace identical geometry regardless of travel
 * direction. SVG arcs with sweep=1 bulge to the left of travel (y-down coords).
 */
function edgePath(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  side: 0 | 1 | -1,
  tabR: number,
): string {
  if (side === 0) return `L ${x1} ${y1}`;
  const dx = Math.sign(x1 - x0);
  const dy = Math.sign(y1 - y0);
  const sweep = dx !== 0 ? ((side === 1) === dx < 0 ? 1 : 0) : (side === 1) === dy > 0 ? 1 : 0;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const ax = mx - dx * tabR;
  const ay = my - dy * tabR;
  const bx = mx + dx * tabR;
  const by = my + dy * tabR;
  return `L ${ax} ${ay} A ${tabR} ${tabR} 0 0 ${sweep} ${bx} ${by} L ${x1} ${y1}`;
}

/** Clockwise jigsaw outline for a piece, in absolute scene coordinates. */
export function piecePath(row: number, col: number, g: JigsawGeometry): string {
  const x = col * g.cellW;
  const y = row * g.cellH;
  const top: 0 | 1 | -1 = row === 0 ? 0 : hSign(row, col);
  const bottom: 0 | 1 | -1 = row === g.rows - 1 ? 0 : hSign(row + 1, col);
  const left: 0 | 1 | -1 = col === 0 ? 0 : vSign(row, col);
  const right: 0 | 1 | -1 = col === g.cols - 1 ? 0 : vSign(row, col + 1);
  return [
    `M ${x} ${y}`,
    edgePath(x, y, x + g.cellW, y, top, g.tabR),
    edgePath(x + g.cellW, y, x + g.cellW, y + g.cellH, right, g.tabR),
    edgePath(x + g.cellW, y + g.cellH, x, y + g.cellH, bottom, g.tabR),
    edgePath(x, y + g.cellH, x, y, left, g.tabR),
    'Z',
  ].join(' ');
}

/**
 * The 480×360 cat scene. `uid` suffixes gradient ids so the twelve per-piece
 * copies don't share document-wide SVG ids.
 */
export function CatArt({ uid = '' }: { uid?: string }) {
  const sky = `cat-sky${uid}`;
  const fur = `cat-fur${uid}`;
  return (
    <g>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ed1f0" />
          <stop offset="1" stopColor="#e6f6ff" />
        </linearGradient>
        <linearGradient id={fur} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6a13c" />
          <stop offset="1" stopColor="#e07b2a" />
        </linearGradient>
      </defs>

      {/* sky + ground */}
      <rect width={IMG_W} height={IMG_H} fill={`url(#${sky})`} />
      <rect y="268" width={IMG_W} height="92" fill="#8ccf6f" />
      <rect y="268" width={IMG_W} height="10" fill="#7abf5f" />

      {/* sun */}
      <circle cx="70" cy="60" r="40" fill="#ffd75e" opacity="0.35" />
      <circle cx="70" cy="60" r="26" fill="#ffd75e" />
      <g stroke="#ffd75e" strokeWidth="4" strokeLinecap="round">
        <line x1="70" y1="18" x2="70" y2="28" />
        <line x1="70" y1="92" x2="70" y2="102" />
        <line x1="28" y1="60" x2="38" y2="60" />
        <line x1="102" y1="60" x2="112" y2="60" />
        <line x1="40" y1="30" x2="47" y2="37" />
        <line x1="93" y1="83" x2="100" y2="90" />
        <line x1="100" y1="30" x2="93" y2="37" />
        <line x1="47" y1="83" x2="40" y2="90" />
      </g>

      {/* clouds */}
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="176" cy="56" rx="34" ry="14" />
        <ellipse cx="200" cy="46" rx="24" ry="12" />
        <ellipse cx="352" cy="40" rx="30" ry="12" />
        <ellipse cx="330" cy="50" rx="22" ry="10" />
      </g>

      {/* balloon (left) + butterfly (right) */}
      <line x1="50" y1="166" x2="56" y2="216" stroke="#c94f5e" strokeWidth="1.5" />
      <circle cx="50" cy="150" r="17" fill="#ef6461" />
      <path
        d="M46 144 q4 -5 9 -1"
        stroke="#ffb3ad"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <g transform="translate(404 96)">
        <ellipse cx="-8" cy="-4" rx="10" ry="7" fill="#f7b32b" transform="rotate(-24)" />
        <ellipse cx="8" cy="-4" rx="10" ry="7" fill="#f78fb3" transform="rotate(24)" />
        <line
          x1="0"
          y1="-10"
          x2="0"
          y2="10"
          stroke="#5a4632"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>

      {/* yarn ball */}
      <circle cx="382" cy="318" r="22" fill="#e2557b" />
      <path
        d="M362 312 q20 -10 40 2 M361 322 q22 -8 42 2 M366 332 q18 -8 34 0"
        stroke="#c23a60"
        strokeWidth="2.5"
        fill="none"
      />
      <path
        d="M402 330 q28 6 44 -6"
        stroke="#e2557b"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />

      {/* flowers */}
      <g>
        <line x1="58" y1="304" x2="58" y2="336" stroke="#5f9e4a" strokeWidth="3" />
        <g fill="#f78fb3">
          <circle cx="58" cy="290" r="7" />
          <circle cx="46" cy="298" r="7" />
          <circle cx="70" cy="298" r="7" />
          <circle cx="50" cy="310" r="7" />
          <circle cx="66" cy="310" r="7" />
        </g>
        <circle cx="58" cy="301" r="6" fill="#ffd75e" />
      </g>
      <g>
        <line x1="440" y1="290" x2="440" y2="318" stroke="#5f9e4a" strokeWidth="3" />
        <g fill="#b28ff7">
          <circle cx="440" cy="272" r="6" />
          <circle cx="430" cy="280" r="6" />
          <circle cx="450" cy="280" r="6" />
          <circle cx="433" cy="290" r="6" />
          <circle cx="447" cy="290" r="6" />
        </g>
        <circle cx="440" cy="282" r="5" fill="#ffd75e" />
      </g>

      {/* shadow under cat */}
      <ellipse cx="240" cy="330" rx="98" ry="14" fill="#000000" opacity="0.12" />

      {/* tail */}
      <path
        d="M316 296 C 366 302 380 252 350 232"
        stroke="#e8862f"
        strokeWidth="16"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M352 236 q6 -3 4 -10"
        stroke="#c96a1e"
        strokeWidth="16"
        strokeLinecap="round"
        fill="none"
      />

      {/* body */}
      <ellipse cx="240" cy="272" rx="80" ry="58" fill={`url(#${fur})`} />
      <g stroke="#d1691f" strokeWidth="8" strokeLinecap="round" fill="none">
        <path d="M172 248 q14 10 12 26" />
        <path d="M308 248 q-14 10 -12 26" />
      </g>
      <ellipse cx="240" cy="286" rx="38" ry="40" fill="#fde8cf" />

      {/* front paws */}
      <ellipse cx="210" cy="322" rx="22" ry="12" fill="#f6a13c" />
      <ellipse cx="270" cy="322" rx="22" ry="12" fill="#f6a13c" />
      <g stroke="#d1691f" strokeWidth="2" strokeLinecap="round">
        <line x1="204" y1="318" x2="204" y2="328" />
        <line x1="214" y1="318" x2="214" y2="328" />
        <line x1="264" y1="318" x2="264" y2="328" />
        <line x1="274" y1="318" x2="274" y2="328" />
      </g>

      {/* ears */}
      <path d="M196 128 L 176 68 L 238 104 Z" fill={`url(#${fur})`} />
      <path d="M284 128 L 304 68 L 242 104 Z" fill={`url(#${fur})`} />
      <path d="M198 116 L 188 84 L 224 104 Z" fill="#f9b8c4" />
      <path d="M282 116 L 292 84 L 256 104 Z" fill="#f9b8c4" />

      {/* head */}
      <circle cx="240" cy="168" r="58" fill={`url(#${fur})`} />
      <g stroke="#d1691f" strokeWidth="7" strokeLinecap="round">
        <line x1="240" y1="112" x2="240" y2="132" />
        <line x1="222" y1="116" x2="226" y2="132" />
        <line x1="258" y1="116" x2="254" y2="132" />
      </g>

      {/* eyes */}
      <g>
        <ellipse cx="217" cy="162" rx="12" ry="14" fill="#6db33f" />
        <ellipse cx="263" cy="162" rx="12" ry="14" fill="#6db33f" />
        <ellipse cx="217" cy="163" rx="4.5" ry="11" fill="#233018" />
        <ellipse cx="263" cy="163" rx="4.5" ry="11" fill="#233018" />
        <circle cx="220" cy="156" r="3" fill="#ffffff" />
        <circle cx="266" cy="156" r="3" fill="#ffffff" />
      </g>

      {/* muzzle */}
      <ellipse cx="240" cy="198" rx="30" ry="21" fill="#fff4e6" />
      <path d="M232 190 L 248 190 L 240 200 Z" fill="#e8788a" />
      <path
        d="M240 200 q -3 8 -12 8 M240 200 q 3 8 12 8"
        stroke="#a86a3f"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />

      {/* whiskers */}
      <g stroke="#8a5a33" strokeWidth="2" strokeLinecap="round">
        <line x1="206" y1="190" x2="152" y2="182" />
        <line x1="206" y1="198" x2="150" y2="200" />
        <line x1="208" y1="206" x2="158" y2="218" />
        <line x1="274" y1="190" x2="328" y2="182" />
        <line x1="274" y1="198" x2="330" y2="200" />
        <line x1="272" y1="206" x2="322" y2="218" />
      </g>
    </g>
  );
}

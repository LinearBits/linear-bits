import { useEffect, useMemo, useRef, useState } from 'react';
import { PuzzleIcon, RotateCcwIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@linear-anim/runtime';
import { getDesignJigsaw, type DesignJigsawSpec, type JigsawTabShape } from './jigsawRegistry';
import './design-jigsaw.css';

const PW_MAX = 264; // piece body width at full size
const PW_MIN = 160; // narrowest the pieces shrink to before wrapping
const PH = 72; // piece height
const TD = 15; // tab / notch depth
const R = 11; // corner radius

/**
 * Path segment along a vertical edge at `x0`, top to bottom, bulging toward
 * +x by TD. On a clue's right edge (+x is outside) it reads as a tab; on an
 * answer's left edge (+x is inside) the same profile reads as the notch —
 * which is exactly why matching pairs interlock pixel-perfectly.
 */
function edgeSeg(shape: JigsawTabShape, x0: number, midY: number): string {
  const span = shape === 'knob' ? 30 : shape === 'key' ? 26 : 28;
  const yA = midY - span / 2;
  const yB = midY + span / 2;
  const d = TD;
  switch (shape) {
    case 'knob':
      return `L ${x0} ${yA} A ${span / 2} ${span / 2} 0 0 1 ${x0} ${yB}`;
    case 'key':
      return `L ${x0} ${yA} L ${x0 + d} ${yA} L ${x0 + d} ${yB} L ${x0} ${yB}`;
    case 'arrow':
      return `L ${x0} ${yA} L ${x0 + d} ${midY} L ${x0} ${yB}`;
    case 'gem':
      return `L ${x0} ${yA} L ${x0 + d} ${yA + span * 0.3} L ${x0 + d} ${yB - span * 0.3} L ${x0} ${yB}`;
  }
}

function cluePath(shape: JigsawTabShape, w: number): string {
  const h = PH;
  return [
    `M ${R} 0`,
    `H ${w - R}`,
    `Q ${w} 0 ${w} ${R}`,
    edgeSeg(shape, w, h / 2),
    `L ${w} ${h - R}`,
    `Q ${w} ${h} ${w - R} ${h}`,
    `H ${R}`,
    `Q 0 ${h} 0 ${h - R}`,
    `V ${R}`,
    `Q 0 0 ${R} 0`,
    'Z',
  ].join(' ');
}

function answerPath(shape: JigsawTabShape, w: number): string {
  const h = PH;
  return [
    `M ${R} 0`,
    `Q 0 0 0 ${R}`,
    edgeSeg(shape, 0, h / 2),
    `L 0 ${h - R}`,
    `Q 0 ${h} ${R} ${h}`,
    `H ${w - R}`,
    `Q ${w} ${h} ${w} ${h - R}`,
    `V ${R}`,
    `Q ${w} 0 ${w - R} 0`,
    'Z',
  ].join(' ');
}

function PieceSvg({
  kind,
  shape,
  text,
  bodyW,
}: {
  kind: 'clue' | 'answer' | 'socket';
  shape: JigsawTabShape;
  text?: string;
  bodyW: number;
}) {
  const isClue = kind === 'clue';
  const d = isClue ? cluePath(shape, bodyW) : answerPath(shape, bodyW);
  const w = isClue ? bodyW + TD : bodyW;
  const textX = isClue ? 12 : TD + 9;
  const textW = isClue ? bodyW - 24 : bodyW - TD - 20;
  return (
    <svg
      className={cn('jig-svg', `jig-svg--${kind}`)}
      width={w + 2}
      height={PH + 2}
      viewBox={`-1 -1 ${w + 2} ${PH + 2}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="jig-shape" d={d} />
      {text ? (
        <foreignObject x={textX} y={4} width={textW} height={PH - 8}>
          <div className="jig-text">{text}</div>
        </foreignObject>
      ) : null}
    </svg>
  );
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

interface TrayPiece {
  id: string;
  shape: JigsawTabShape;
  label: string;
  pairId: string | null;
  whyNot?: string;
}

interface ConfettiBit {
  id: number;
  left: number;
  delay: number;
  duration: number;
  drift: number;
  spin: number;
  size: number;
  tone: number;
}

const CONFETTI_COUNT = 110;
const CONFETTI_TONES = 5;
const CONFETTI_MAX_MS = 4600;

function makeConfetti(): ConfettiBit[] {
  return Array.from({ length: CONFETTI_COUNT }, (_, id) => ({
    id,
    left: Math.random() * 100,
    delay: Math.random() * 0.6,
    duration: 2.2 + Math.random() * 1.6,
    drift: (Math.random() - 0.5) * 220,
    spin: (Math.random() < 0.5 ? -1 : 1) * (380 + Math.random() * 620),
    size: 6 + Math.random() * 7,
    tone: id % CONFETTI_TONES,
  }));
}

function trayPiecesOf(spec: DesignJigsawSpec): TrayPiece[] {
  return [
    ...spec.pairs.map((p) => ({ id: p.id, shape: p.shape, label: p.answer, pairId: p.id })),
    ...(spec.traps ?? []).map((t) => ({
      id: t.id,
      shape: t.shape,
      label: t.label,
      pairId: null,
      whyNot: t.whyNot,
    })),
  ];
}

/**
 * Insight jigsaw for the design problem board. Clue pieces (facts from the
 * statement) sit fixed on the left; the tray holds the design moves plus a
 * few red herrings. Only the move a clue *forces* locks into its socket —
 * connector shapes are keyed per pair, but traps reuse shapes on purpose so
 * shape alone can't be trusted. Solving all pairs reveals the blueprint.
 */
export function DesignJigsaw({ problemId }: { problemId?: string | undefined }) {
  const spec = problemId ? getDesignJigsaw(problemId) : undefined;
  if (!spec) return null;
  return <JigsawBoard key={problemId} spec={spec} />;
}

function JigsawBoard({ spec }: { spec: DesignJigsawSpec }) {
  const pieces = useMemo(() => trayPiecesOf(spec), [spec]);
  const byId = useMemo(() => new Map(pieces.map((p) => [p.id, p])), [pieces]);

  const [order, setOrder] = useState<string[]>(() => shuffle(pieces.map((p) => p.id)));
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [reject, setReject] = useState<{ socketId: string; msg: string; at: number } | null>(null);
  const [drag, setDrag] = useState<{ pieceId: string; x: number; y: number } | null>(null);
  const [hoverSocket, setHoverSocket] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const dragInfo = useRef<{
    pieceId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const rejectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(rejectTimer.current), []);

  // Shrink the pieces with the board so a clue + answer pair stays on one row.
  const [bodyW, setBodyW] = useState(PW_MAX);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      // A row spends 2·bodyW + TD + 4 (svg stroke pads) − 14 (interlock) px.
      const contentW = el.clientWidth - 24;
      setBodyW(Math.max(PW_MIN, Math.min(PW_MAX, Math.floor((contentW - 4) / 2))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const placedPieceIds = new Set(Object.values(placed));
  const done = spec.pairs.every((p) => placed[p.id]);
  const progress = Object.keys(placed).length;

  // Rain confetti once when the last pair locks; reset re-arms it.
  const [confetti, setConfetti] = useState<ConfettiBit[] | null>(null);
  const celebrated = useRef(false);
  useEffect(() => {
    if (!done) {
      celebrated.current = false;
      return undefined;
    }
    if (celebrated.current) return undefined;
    celebrated.current = true;
    const reduce =
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    setConfetti(makeConfetti());
    const timer = setTimeout(() => setConfetti(null), CONFETTI_MAX_MS);
    return () => clearTimeout(timer);
  }, [done]);

  const attempt = (pieceId: string, socketId: string) => {
    const piece = byId.get(pieceId);
    const pair = spec.pairs.find((p) => p.id === socketId);
    if (!piece || !pair || placed[socketId]) return;
    clearTimeout(rejectTimer.current);
    if (piece.pairId === socketId) {
      setPlaced((prev) => ({ ...prev, [socketId]: pieceId }));
      setSelected(null);
      setReject(null);
    } else {
      const msg = piece.whyNot ?? 'Right idea, wrong clue — this piece locks into a different row.';
      setReject({ socketId, msg, at: Date.now() });
      rejectTimer.current = setTimeout(() => setReject(null), 5200);
    }
  };

  const toLocal = (clientX: number, clientY: number) => {
    const el = rootRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const scale = el.offsetWidth ? rect.width / el.offsetWidth : 1;
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  };

  const socketAtPoint = (clientX: number, clientY: number): string | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const socket = el?.closest?.('[data-jig-socket]');
    return socket?.getAttribute('data-jig-socket') ?? null;
  };

  const onPiecePointerDown = (e: React.PointerEvent, pieceId: string) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { pieceId, startX: e.clientX, startY: e.clientY, moved: false };
  };

  const onPiecePointerMove = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    if (!info) return;
    if (!info.moved && Math.hypot(e.clientX - info.startX, e.clientY - info.startY) < 5) return;
    info.moved = true;
    const { x, y } = toLocal(e.clientX, e.clientY);
    setDrag({ pieceId: info.pieceId, x, y });
    setHoverSocket(socketAtPoint(e.clientX, e.clientY));
  };

  const onPiecePointerUp = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    dragInfo.current = null;
    if (!info) return;
    if (info.moved) {
      // A drag that ends off the origin button fires no click, so the flag
      // must not outlive this gesture — clear it once the click window passes.
      suppressClick.current = true;
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      const socketId = socketAtPoint(e.clientX, e.clientY);
      if (socketId) attempt(info.pieceId, socketId);
      setDrag(null);
      setHoverSocket(null);
    }
  };

  const onPieceClick = (pieceId: string) => {
    if (suppressClick.current) return;
    setSelected((s) => (s === pieceId ? null : pieceId));
  };

  const reset = () => {
    clearTimeout(rejectTimer.current);
    setPlaced({});
    setSelected(null);
    setReject(null);
    setDrag(null);
    setHoverSocket(null);
    setOrder(shuffle(pieces.map((p) => p.id)));
  };

  const trayIds = order.filter((id) => !placedPieceIds.has(id));
  const leftoverTraps = done
    ? trayIds.map((id) => byId.get(id)).filter((p): p is TrayPiece => !!p && !p.pairId)
    : [];

  return (
    <div ref={rootRef} className="design-jigsaw nodrag nopan">
      <div className="jig-head">
        <PuzzleIcon className="jig-head__icon" aria-hidden />
        <div className="jig-head__text">
          <span className="jig-head__prompt">{spec.prompt}</span>
        </div>
        <span
          className="jig-head__progress"
          aria-label={`${progress} of ${spec.pairs.length} placed`}
        >
          {progress}/{spec.pairs.length}
        </span>
        <button
          tabIndex={0}
          type="button"
          className="jig-head__reset"
          onClick={reset}
          title="Reset puzzle"
          aria-label="Reset puzzle"
        >
          <RotateCcwIcon aria-hidden />
        </button>
      </div>

      <div className="jig-rows">
        {spec.pairs.map((pair) => {
          const placedId = placed[pair.id];
          const placedPiece = placedId ? byId.get(placedId) : undefined;
          const isReject = reject?.socketId === pair.id;
          return (
            <div key={pair.id} className={cn('jig-row-wrap', placedId && 'is-locked')}>
              <div className="jig-row">
                <div className="jig-clue">
                  <PieceSvg bodyW={bodyW} kind="clue" shape={pair.shape} text={pair.clue} />
                </div>
                <button
                  tabIndex={!!placedId ? -1 : 0}
                  type="button"
                  className={cn(
                    'jig-socket',
                    placedId && 'is-locked',
                    isReject && 'is-reject',
                    !placedId && (hoverSocket === pair.id || (selected && !drag)) && 'is-target',
                  )}
                  data-jig-socket={pair.id}
                  disabled={!!placedId}
                  onClick={() => selected && attempt(selected, pair.id)}
                  aria-label={
                    placedPiece ? `Locked: ${placedPiece.label}` : `Socket for clue: ${pair.clue}`
                  }
                >
                  {placedPiece ? (
                    <PieceSvg
                      bodyW={bodyW}
                      key={placedPiece.id}
                      kind="answer"
                      shape={pair.shape}
                      text={placedPiece.label}
                    />
                  ) : (
                    <PieceSvg bodyW={bodyW} kind="socket" shape={pair.shape} />
                  )}
                </button>
              </div>
              {placedId ? (
                <div className="jig-why">{pair.why}</div>
              ) : isReject ? (
                <div key={reject.at} className="jig-why jig-why--no">
                  {reject.msg}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {done ? (
        <div className="jig-reveal">
          <div className="jig-reveal__head">
            <SparklesIcon className="jig-reveal__icon" aria-hidden />
            <span>{spec.reveal.headline}</span>
          </div>
          {spec.reveal.code ? (
            <pre className="jig-reveal__code">{spec.reveal.code.join('\n')}</pre>
          ) : null}
          {spec.reveal.complexity ? (
            <span className="jig-reveal__chip">{spec.reveal.complexity}</span>
          ) : null}
          {leftoverTraps.length > 0 ? (
            <div className="jig-reveal__traps">
              <span className="jig-tray__label">Red herrings you dodged</span>
              {leftoverTraps.map((t) => (
                <div key={t.id} className="jig-reveal__trap">
                  <span className="jig-reveal__trap-label">{t.label}</span>
                  <span className="jig-reveal__trap-why">{t.whyNot}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="jig-tray">
          <span className="jig-tray__label">Pieces — drag onto a clue, or tap then tap a slot</span>
          <div className="jig-tray__pieces">
            {trayIds.map((id) => {
              const piece = byId.get(id);
              if (!piece) return null;
              return (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  className={cn(
                    'jig-piece',
                    selected === id && 'is-selected',
                    drag?.pieceId === id && 'is-dragging',
                  )}
                  onPointerDown={(e) => onPiecePointerDown(e, id)}
                  onPointerMove={onPiecePointerMove}
                  onPointerUp={onPiecePointerUp}
                  onPointerCancel={() => {
                    dragInfo.current = null;
                    setDrag(null);
                    setHoverSocket(null);
                  }}
                  onClick={() => onPieceClick(id)}
                  aria-pressed={selected === id}
                  aria-label={`Piece: ${piece.label}`}
                >
                  <PieceSvg bodyW={bodyW} kind="answer" shape={piece.shape} text={piece.label} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {drag ? (
        <div className="jig-ghost" style={{ left: drag.x, top: drag.y }}>
          <PieceSvg
            bodyW={bodyW}
            kind="answer"
            shape={byId.get(drag.pieceId)?.shape ?? 'knob'}
            text={byId.get(drag.pieceId)?.label ?? ''}
          />
        </div>
      ) : null}

      {confetti ? (
        <div className="jig-confetti" aria-hidden="true">
          {confetti.map((bit) => (
            <i
              key={bit.id}
              className={`jig-confetti__bit jig-confetti__bit--t${bit.tone}`}
              style={
                {
                  left: `${bit.left}%`,
                  width: bit.size,
                  height: bit.size * 1.7,
                  animationDelay: `${bit.delay}s`,
                  animationDuration: `${bit.duration}s`,
                  '--jig-drift': `${bit.drift}px`,
                  '--jig-spin': `${bit.spin}deg`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export { hasDesignJigsaw } from './jigsawRegistry';

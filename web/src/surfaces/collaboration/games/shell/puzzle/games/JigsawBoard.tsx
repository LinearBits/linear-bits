/**
 * The Cat Jigsaw board. Pieces are xyflow nodes; drop one within snap range of
 * a true neighbour and the clusters lock and move together until the whole
 * picture is assembled. The rules live in `jigsawLib`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNodesState, useReactFlow, type OnNodeDrag } from '@xyflow/react';
import { ShuffleIcon, Wand2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../../locale';
import { makeGeometry } from '../catArt';
import { Confetti, GameBoard, GameToolbar, TOOL_BTN } from '../gameCanvas';
import { MuteToggle, PeekOverlay, PeekToggle, SizeSelect, useGameMute } from '../gameControls';
import { playMiss, playSnap, playWin, recordScore } from '../lib';
import type { PictureDef } from '../photoPicker';
import { useGameNightChannel, useSeat } from '../room';
import {
  adoptUnions,
  clusterLinks,
  clusterMembers,
  countClusters,
  dragItems,
  findRoot,
  freshParents,
  JIGSAW_BOARD_H,
  JIGSAW_BOARD_W,
  jigsawPercent,
  lockAll,
  resolveDrop,
  scatterNodes,
  solvedPosition,
  withDropSettled,
  withMatesFollowing,
  withRemoteDrag,
  withRemoteDrop,
  type JigMsg,
  type PieceFlowNode,
  type PieceItem,
} from './jigsawLib';
import { jigsawNodeTypes, JigsawProgress, JigsawWinCard } from './jigsawParts';

const DIFFICULTIES = [
  { id: '2x3', level: 'easy', rows: 2, cols: 3 },
  { id: '3x4', level: 'classic', rows: 3, cols: 4 },
  { id: '4x5', level: 'tricky', rows: 4, cols: 5 },
] as const;

/** One jigsaw of `picture`: the canvas, its toolbar, and the room sync. */
export function JigsawBoard({
  picture,
  onChangePicture,
}: {
  picture: PictureDef;
  onChangePicture: () => void;
}) {
  const t = useArcadeStrings().puzzle;
  const difficultyOptions = useMemo(
    () =>
      DIFFICULTIES.map((d) => ({
        ...d,
        label: `${t.levels[d.level]} · ${t.pieces(d.rows * d.cols)}`,
      })),
    [t],
  );
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>(DIFFICULTIES[1]);
  const g = useMemo(() => makeGeometry(difficulty.rows, difficulty.cols), [difficulty]);
  const [nodes, setNodes, onNodesChange] = useNodesState<PieceFlowNode>([]);
  const { getNodes } = useReactFlow<PieceFlowNode>();

  // Union-find over piece ids: pieces in one cluster are locked and move together.
  const parentsRef = useRef(freshParents(g));
  const dragStartsRef = useRef(
    new Map<
      string,
      { origin: { x: number; y: number }; mates: Map<string, { x: number; y: number }> }
    >(),
  );
  const fxSeqRef = useRef(1);
  const startedAtRef = useRef<number | null>(null);
  const movesRef = useRef(0);
  const solveTimerRef = useRef<number | null>(null);
  const seat = useSeat();
  const seatRef = useRef(seat);
  seatRef.current = seat;
  const sendRef = useRef<(msg: JigMsg) => void>(() => {});
  const pendingLayoutRef = useRef<{
    dimsId: string;
    items: PieceItem[];
    unions: [string, string][];
  } | null>(null);
  const lastDragSentRef = useRef(0);

  const [fitKey, setFitKey] = useState(0);
  const [clusterCount, setClusterCount] = useState(g.count);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const [autoSolved, setAutoSolved] = useState(false);
  const [solving, setSolving] = useState(false);
  const [peek, setPeek] = useState(false);
  const { muted, mutedRef, toggleMute } = useGameMute();
  const [newBest, setNewBest] = useState(false);

  const percent = jigsawPercent(g.count, clusterCount);

  const find = useCallback((id: string): string => findRoot(parentsRef.current, id), []);

  const clusterOf = useCallback(
    (id: string): string[] => clusterMembers(parentsRef.current, id),
    [],
  );

  const resetBoard = useCallback(() => {
    if (solveTimerRef.current != null) {
      window.clearTimeout(solveTimerRef.current);
      solveTimerRef.current = null;
    }
    dragStartsRef.current.clear();
    parentsRef.current = freshParents(g);
    startedAtRef.current = null;
    movesRef.current = 0;
    setMoves(0);
    setElapsed(0);
    setDone(false);
    setAutoSolved(false);
    setSolving(false);
    setPeek(false);
    setNewBest(false);

    // A pending remote layout (from a friend's shuffle/join-sync) replaces the
    // local scatter so both boards match exactly.
    const pending = pendingLayoutRef.current;
    if (pending && pending.dimsId === `${g.rows}x${g.cols}`) {
      pendingLayoutRef.current = null;
      const byId = new Map(pending.items.map(([id, x, y]) => [id, { x, y }]));
      const nodes = scatterNodes(picture, g).map((n) => ({
        ...n,
        position: byId.get(n.id) ?? n.position,
      }));
      setNodes(nodes);
      setClusterCount(adoptUnions(parentsRef.current, pending.unions));
    } else {
      const nodes = scatterNodes(picture, g);
      setClusterCount(g.count);
      setNodes(nodes);
      if (seatRef.current.connected) {
        sendRef.current({
          k: 'layout',
          dimsId: `${g.rows}x${g.cols}`,
          items: nodes.map((n) => [n.id, n.position.x, n.position.y]),
          unions: [],
        });
      }
    }
    setFitKey((k) => k + 1);
  }, [g, picture, setNodes]);

  useEffect(() => {
    resetBoard();
  }, [resetBoard]);

  useEffect(
    () => () => {
      if (solveTimerRef.current != null) window.clearTimeout(solveTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (done || moves === 0) return;
    const t = window.setInterval(() => {
      if (startedAtRef.current != null) setElapsed(Date.now() - startedAtRef.current);
    }, 500);
    return () => window.clearInterval(t);
  }, [done, moves]);

  const finish = useCallback(
    (natural: boolean) => {
      setDone(true);
      setAutoSolved(!natural);
      setPeek(false);
      if (!natural) return;
      if (!mutedRef.current) playWin();
      const ms = startedAtRef.current != null ? Date.now() - startedAtRef.current : 0;
      setElapsed(ms);
      setNewBest(
        recordScore(`jigsaw:${picture.id}:${g.rows}x${g.cols}`, { ms, moves: movesRef.current }),
      );
    },
    [g, mutedRef, picture.id],
  );

  const onNodeDragStart: OnNodeDrag<PieceFlowNode> = useCallback(
    (_event, node) => {
      const mates = new Map<string, { x: number; y: number }>();
      const cluster = new Set(clusterOf(node.id));
      for (const n of getNodes()) {
        if (cluster.has(n.id)) mates.set(n.id, { ...n.position });
      }
      dragStartsRef.current.set(node.id, { origin: { ...node.position }, mates });
    },
    [clusterOf, getNodes],
  );

  const onNodeDrag: OnNodeDrag<PieceFlowNode> = useCallback(
    (_event, node) => {
      const start = dragStartsRef.current.get(node.id);
      if (!start) return;
      const dx = node.position.x - start.origin.x;
      const dy = node.position.y - start.origin.y;
      const delta = { x: dx, y: dy };
      // Skip the dragged node and any mate with its own live drag (concurrent touch+mouse).
      setNodes((nds) =>
        withMatesFollowing(nds, node.id, start.mates, delta, dragStartsRef.current),
      );
      // Stream the dragged cluster to the room so friends watch pieces move live.
      const now = Date.now();
      if (seatRef.current.connected && now - lastDragSentRef.current > 90) {
        lastDragSentRef.current = now;
        sendRef.current({ k: 'drag', items: dragItems(node, start.mates, delta) });
      }
    },
    [setNodes],
  );

  const onNodeDragStop: OnNodeDrag<PieceFlowNode> = useCallback(
    (_event, node) => {
      dragStartsRef.current.delete(node.id);
      if (done || solving) return;
      startedAtRef.current ??= Date.now();
      movesRef.current += 1;
      setMoves(movesRef.current);

      const parents = parentsRef.current;
      const outcome = resolveDrop(node, getNodes(), parents, g);
      if (!outcome) return;
      const { pos, unions, snapped, corrected, missed, finalMembers, fxById } = outcome;
      if (snapped && !mutedRef.current) playSnap();
      if (missed && !mutedRef.current) playMiss();

      if (snapped || corrected || fxById.size > 0) {
        const fxKey = fxSeqRef.current++;
        setNodes((nds) => withDropSettled(nds, pos, fxById, fxKey));
      }

      if (snapped) {
        const clusters = countClusters(parents);
        setClusterCount(clusters);
        if (clusters === 1) finish(true);
      }

      if (seatRef.current.connected) {
        sendRef.current({
          k: 'drop',
          items: finalMembers.flatMap((id) => {
            const p = pos.get(id);
            return p ? [[id, p.x, p.y] as PieceItem] : [];
          }),
          unions,
        });
      }
    },
    [done, finish, g, getNodes, mutedRef, setNodes, solving],
  );

  /** Glide every piece to its solved slot, then mark the puzzle complete. */
  const solveIt = useCallback(
    (remote = false) => {
      if (done || solving) return;
      if (!remote && seatRef.current.connected) sendRef.current({ k: 'solve' });
      setSolving(true);
      setPeek(false);
      dragStartsRef.current.clear();
      setNodes((nds) =>
        nds.map((n) => ({ ...n, position: solvedPosition(n.data.row, n.data.col, g) })),
      );
      solveTimerRef.current = window.setTimeout(() => {
        solveTimerRef.current = null;
        lockAll(parentsRef.current);
        setClusterCount(1);
        setSolving(false);
        finish(false);
      }, 950);
    },
    [done, finish, g, setNodes, solving],
  );

  const sendMsg = useGameNightChannel<JigMsg>('jig', (msg) => {
    if (msg.k === 'layout') {
      pendingLayoutRef.current = { dimsId: msg.dimsId, items: msg.items, unions: msg.unions };
      if (msg.dimsId !== difficulty.id) {
        const next = DIFFICULTIES.find((d) => d.id === msg.dimsId);
        if (next) setDifficulty(next); // the reset effect consumes the pending layout
      } else {
        resetBoard();
      }
    } else if (msg.k === 'drag') {
      setNodes((nds) => withRemoteDrag(nds, msg.items, dragStartsRef.current));
    } else if (msg.k === 'drop') {
      const parents = parentsRef.current;
      for (const [a, b] of msg.unions) parents.set(find(a), find(b));
      const fxKey = fxSeqRef.current++;
      setNodes((nds) => withRemoteDrop(nds, msg.items, msg.unions.length > 0, fxKey));
      if (msg.unions.length > 0) {
        if (!mutedRef.current) playSnap();
        const clusters = countClusters(parents);
        setClusterCount(clusters);
        if (clusters === 1) finish(true);
      }
    } else {
      solveIt(true);
    }
  });
  sendRef.current = sendMsg;

  // The host pushes its live layout (positions + merges) when a friend joins.
  const wasConnectedRef = useRef(false);
  useEffect(() => {
    if (seat.connected && !wasConnectedRef.current && seat.isHost) {
      sendMsg({
        k: 'layout',
        dimsId: difficulty.id,
        items: getNodes().map((n) => [n.id, n.position.x, n.position.y]),
        unions: clusterLinks(parentsRef.current),
      });
    }
    wasConnectedRef.current = seat.connected;
  }, [seat.connected, seat.isHost, sendMsg, difficulty.id, getNodes]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GameToolbar
        status={
          <JigsawProgress percent={percent} pieces={g.count} elapsed={elapsed} moves={moves} />
        }
        controls={
          <>
            <SizeSelect
              label={t.difficulty}
              value={difficulty.id}
              options={difficultyOptions}
              onChange={setDifficulty}
            />
            <PeekToggle peek={peek} disabled={done} onToggle={() => setPeek((v) => !v)} />
            <button
              tabIndex={done || solving ? -1 : 0}
              type="button"
              onClick={() => solveIt()}
              disabled={done || solving}
              className={TOOL_BTN}
            >
              <Wand2Icon className="h-3.5 w-3.5" />
              {t.solve}
            </button>
            <button tabIndex={0} type="button" onClick={resetBoard} className={TOOL_BTN}>
              <ShuffleIcon className="h-3.5 w-3.5" />
              {t.shuffle}
            </button>
            <MuteToggle muted={muted} onToggle={toggleMute} />
          </>
        }
      />

      <GameBoard
        boardW={JIGSAW_BOARD_W}
        boardH={JIGSAW_BOARD_H}
        fitKey={fitKey}
        className={cn(solving && 'jigsaw-solving')}
        flowProps={{
          nodes,
          onNodesChange,
          nodeTypes: jigsawNodeTypes,
          onNodeDragStart,
          onNodeDrag,
          onNodeDragStop,
          nodesDraggable: !done && !solving,
        }}
      >
        {peek && !done ? <PeekOverlay picture={picture} /> : null}
        <Confetti active={done && !autoSolved} />
        {done ? (
          <JigsawWinCard
            autoSolved={autoSolved}
            pieces={g.count}
            elapsed={elapsed}
            moves={moves}
            newBest={newBest}
            onPlayAgain={resetBoard}
            onChangePicture={onChangePicture}
          />
        ) : null}
      </GameBoard>
    </div>
  );
}

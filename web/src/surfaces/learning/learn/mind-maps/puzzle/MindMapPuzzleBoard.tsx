import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react';
import { ArrowUpRightIcon, BrainIcon, CheckIcon, CheckCircle2Icon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import { useLearningStateResolver } from '@/store/study';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import type { MindMapAtlasBranch, MindMapAtlasTab } from '../mindMapAtlasData';
import { MindMapMemorySceneButton } from '../memory/MindMapMemorySceneButton';
import { PuzzlePiece } from './PuzzlePiece';
import {
  PUZZLE_BLEED,
  puzzleJointOffset,
  type PuzzleJointSpec,
  type PuzzleJointState,
} from './puzzleGeometry';
import { ASSEMBLED } from './puzzleLayout';
import './MindMapPuzzleBoard.css';
import '../mind-maps-flat.css';

/** Below this board width the pieces restack into an interlocking column. */
const STACK_BREAKPOINT = 640;

type BranchVisualProps = { tabId: MindMapAtlasTab['id']; branchId: string };
type Slot = 0 | 1 | 2 | 3;

const NONE_REVEALED: ReadonlySet<string> = new Set();
const FALLBACK_SOCKETS: readonly number[] = ASSEMBLED.core.map((joint) => joint.at);

function jointState(recallMode: boolean, hidden: boolean, revealed: boolean): PuzzleJointState {
  if (!recallMode) return 'locked';
  if (hidden) return 'open';
  return revealed ? 'hot' : 'locked';
}

function normalizeExampleKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function BranchContent({
  branch,
  tabId,
  index,
  hidden,
  recallMode,
  bodyId,
  BranchVisual,
  catalogLookup,
  isSolved,
  onOpenExample,
}: {
  branch: MindMapAtlasBranch;
  tabId: MindMapAtlasTab['id'];
  index: number;
  hidden: boolean;
  recallMode: boolean;
  bodyId?: string | undefined;
  BranchVisual: ComponentType<BranchVisualProps>;
  catalogLookup: ReadonlyMap<string, Item>;
  isSolved: (item: Item) => boolean;
  onOpenExample: (itemId: string) => void;
}) {
  return (
    <>
      <span className="mind-map-puzzle__branch-top">
        <span className="mind-map-puzzle__branch-hook">{branch.hook}</span>
        {recallMode && !hidden ? (
          <span className="mind-map-puzzle__checked">
            <CheckIcon size={11} aria-hidden="true" />
            snapped in
          </span>
        ) : (
          <span className="mind-map-puzzle__branch-index" aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
        )}
      </span>
      <h3>{branch.title}</h3>

      {hidden ? (
        <span className="mind-map-puzzle__recall-prompt">
          <BrainIcon size={18} aria-hidden="true" />
          Name the signal, move, and examples
          <small>Tap to snap the piece in</small>
        </span>
      ) : (
        <span className="mind-map-puzzle__branch-body" id={bodyId}>
          <span className="mind-map-puzzle__branch-line">
            <strong>Spot</strong>
            <span>{branch.signal}</span>
          </span>
          <span className="mind-map-puzzle__branch-line">
            <strong>Move</strong>
            <span>{branch.move}</span>
          </span>
          <span className="mind-map-puzzle__examples">
            {branch.examples.map((example) => {
              const matched = catalogLookup.get(normalizeExampleKey(example));
              if (!matched || recallMode) {
                return <span key={example}>{example}</span>;
              }
              const solved = isSolved(matched);
              return (
                <button
                  tabIndex={0}
                  key={example}
                  type="button"
                  data-testid={`mind-map-example-link-${matched.id}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenExample(matched.id);
                  }}
                  title={`Open ${matched.title} in Studio`}
                  className="mind-map-puzzle__example-link"
                >
                  {solved ? (
                    <CheckCircle2Icon
                      size={11}
                      className="shrink-0 text-emerald-500"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{example}</span>
                  <ArrowUpRightIcon size={10} className="shrink-0 opacity-70" aria-hidden="true" />
                </button>
              );
            })}
          </span>
          <BranchVisual tabId={tabId} branchId={branch.id} />
        </span>
      )}
    </>
  );
}

export function MindMapPuzzleBoard({
  mindMap,
  coreHeadingLevel = 'h2',
  recallMode = false,
  revealedBranches,
  onToggleBranch,
  BranchVisual,
}: {
  mindMap: MindMapAtlasTab;
  coreHeadingLevel?: 'h2' | 'h3';
  recallMode?: boolean;
  revealedBranches?: ReadonlySet<string>;
  onToggleBranch?: (branchId: string) => void;
  BranchVisual: ComponentType<BranchVisualProps>;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const workspaceNav = useOptionalWorkspaceNavigation();
  const openExample = (id: string) => {
    if (workspaceNav) workspaceNav.openProblem(id);
    else navigateToAppUrl(buildWorkspaceEntryUrl({ itemId: id }));
  };
  const catalogLookup = useMemo(() => {
    const map = new Map<string, Item>();
    for (const item of catalog.items) {
      if (item.kind !== 'problem') continue;
      const key = normalizeExampleKey(item.title);
      if (key && !map.has(key)) map.set(key, item);
    }
    return map;
  }, [catalog.items]);
  const isSolved = (item: Item) => {
    const st = learningStateFor(item);
    return st.completed || st.mastered;
  };
  const pieceRefs = useRef(new Map<number, HTMLDivElement>());
  // One callback ref per slot for the board's life: a fresh closure per render
  // would have React detach and re-attach every piece on each render.
  const pieceRefCallbacks = useRef(new Map<number, (node: HTMLDivElement | null) => void>());
  const [stacked, setStacked] = useState(false);
  // Where each branch's tab actually lands on the core's flank, as a fraction
  // of core height. Measured rather than assumed so the seam stays flush at
  // any board height, row gap, or piece content.
  const [sockets, setSockets] = useState<readonly number[]>(FALLBACK_SOCKETS);
  const stackedRef = useRef(stacked);
  stackedRef.current = stacked;
  const bodyIdBase = useId();

  const Icon = courseIcon(mindMap.icon);
  const CoreHeading = coreHeadingLevel;
  const revealed = revealedBranches ?? NONE_REVEALED;

  const branchState = mindMap.branches.map((branch) => {
    const isRevealed = revealed.has(branch.id);
    const hidden = recallMode && !isRevealed;
    return { hidden, state: jointState(recallMode, hidden, isRevealed) };
  });

  const coreJoints: PuzzleJointSpec[] = stacked
    ? [{ side: 'bottom', at: 0.5, kind: 'socket', state: 'locked' }]
    : ASSEMBLED.core.map((position, slot) => ({
        side: position.side,
        at: sockets[slot] ?? position.at,
        kind: 'socket',
        state: branchState[slot]?.state ?? 'locked',
      }));

  const branchJoints: PuzzleJointSpec[][] = mindMap.branches.map((_, slot) => {
    const state = branchState[slot]?.state ?? 'locked';
    if (stacked) {
      const joints: PuzzleJointSpec[] = [{ side: 'top', at: 0.5, kind: 'tab', state }];
      if (slot < mindMap.branches.length - 1) {
        joints.push({ side: 'bottom', at: 0.5, kind: 'socket', state: 'locked' });
      }
      return joints;
    }
    // One joint only: the outer flank borders nothing, so it stays a clean edge.
    return [{ ...ASSEMBLED.branch[slot as Slot], kind: 'tab', state }];
  });

  // Derive the core's socket fractions from where the branch tabs really sit.
  // offsetTop/offsetHeight are read (not getBoundingClientRect) so the latch
  // animation's transforms can never bleed into the seam math.
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = board.clientWidth;
        if (width === 0) return;
        const isStacked = width < STACK_BREAKPOINT;
        if (isStacked !== stackedRef.current) {
          // The DOM still shows the old layout; publish the mode switch and let
          // the observer re-fire against the re-rendered layout rather than
          // deriving sockets from stale boxes.
          setStacked(isStacked);
          return;
        }
        if (isStacked) return;
        const box = (slot: number) => {
          const node = pieceRefs.current.get(slot);
          if (!node) return null;
          // The piece overhangs its grid track by one bleed on every side, so
          // stripping the bleed yields the content box the outline is drawn in.
          const height = node.offsetHeight - PUZZLE_BLEED * 2;
          const width = node.offsetWidth - PUZZLE_BLEED * 2;
          return height > 0 && width > 0
            ? { top: node.offsetTop + PUZZLE_BLEED, width, height }
            : null;
        };
        const core = box(-1);
        if (!core) return;
        const next = ASSEMBLED.core.map((joint, slot) => {
          const branch = box(slot);
          if (!branch) return joint.at;
          // puzzleJointOffset re-applies the corner clamp, so a short branch's
          // tab is tracked where it is really drawn, not where 0.5 would put it.
          const tab = puzzleJointOffset(branch.width, branch.height, {
            ...ASSEMBLED.branch[slot as Slot],
            kind: 'tab',
          });
          return Math.min(Math.max((branch.top + tab - core.top) / core.height, 0), 1);
        });
        setSockets((current) =>
          current.length === next.length &&
          current.every((value, index) => Math.abs(value - next[index]!) < 0.0005)
            ? current
            : next,
        );
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(board);
    for (const node of pieceRefs.current.values()) observer?.observe(node);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [mindMap.id, recallMode, stacked]);

  const registerPiece = (slot: number) => {
    let register = pieceRefCallbacks.current.get(slot);
    if (!register) {
      register = (node) => {
        if (node) pieceRefs.current.set(slot, node);
        else pieceRefs.current.delete(slot);
      };
      pieceRefCallbacks.current.set(slot, register);
    }
    return register;
  };

  return (
    <div
      ref={boardRef}
      className="mind-map-puzzle"
      data-layout={stacked ? 'stacked' : 'assembled'}
      role="group"
      aria-label={`${mindMap.title} mind map`}
    >
      <div
        // Keyed by map so stepping the deck replays the latch-in sequence.
        key={mindMap.id}
        className="mind-map-puzzle__piece mind-map-puzzle__piece--core"
        ref={registerPiece(-1)}
        style={{ '--latch-order': 0 } as CSSProperties}
      >
        <PuzzlePiece joints={coreJoints}>
          <article className="mind-map-puzzle__core">
            <span className="mind-map-puzzle__core-orbit" aria-hidden="true">
              <span />
            </span>
            <span className="mind-map-puzzle__core-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <small>North star</small>
            <CoreHeading>{mindMap.title}</CoreHeading>
            <p>{mindMap.core}</p>
            <div>
              <span>{mindMap.mnemonic}</span>
              <span>{mindMap.cost}</span>
            </div>
          </article>
        </PuzzlePiece>
      </div>

      {mindMap.branches.map((branch, index) => {
        const hidden = branchState[index]?.hidden ?? false;
        const isRevealed = revealed.has(branch.id);
        const bodyId = `${bodyIdBase}-${branch.id}`;
        const content = (
          <BranchContent
            branch={branch}
            tabId={mindMap.id}
            index={index}
            hidden={hidden}
            recallMode={recallMode}
            bodyId={recallMode ? bodyId : undefined}
            BranchVisual={BranchVisual}
            catalogLookup={catalogLookup}
            isSolved={isSolved}
            onOpenExample={openExample}
          />
        );
        return (
          <div
            key={`${mindMap.id}:${branch.id}`}
            className="mind-map-puzzle__piece mind-map-puzzle__piece--branch"
            data-slot={index}
            style={{ '--latch-order': index + 1 } as CSSProperties}
            ref={registerPiece(index)}
          >
            <PuzzlePiece joints={branchJoints[index] ?? []} ghost={hidden}>
              {recallMode ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="mind-map-puzzle__branch"
                  data-hidden={hidden || undefined}
                  aria-expanded={isRevealed}
                  aria-label={`${isRevealed ? 'Hide' : 'Reveal'} ${branch.hook}: ${branch.title}`}
                  aria-describedby={isRevealed ? bodyId : undefined}
                  onClick={() => onToggleBranch?.(branch.id)}
                >
                  {content}
                </button>
              ) : (
                <article
                  className="mind-map-puzzle__branch"
                  aria-label={`${branch.hook}: ${branch.title}`}
                >
                  {content}
                </article>
              )}
              {/* Sibling of the recall/study branch (not nested) so the control
                  stays inside the jigsaw clip-path and remains a valid button. */}
              <MindMapMemorySceneButton
                tabId={mindMap.id}
                branchId={branch.id}
                branchTitle={branch.title}
                showTrigger={!hidden}
              />
            </PuzzlePiece>
          </div>
        );
      })}
    </div>
  );
}

import {
  applyMove,
  canonicalMove,
  createState,
  isComplete,
  mustReturn,
  nextEdge,
  simulateCanonical,
  vaultAudit,
  type VaultLevel,
  type VaultMode,
} from '@/surfaces/learning/dojo/games/memo-dfs/engine/vault';
import {
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ProblemArcadeSpec,
} from './arcadeSpec';
import {
  DRAW_ATTEMPTS,
  LAW_ORDER,
  MECHANICS,
  MECHANIC_VARIANTS,
  MODE_OF,
  PAR_WINDOWS,
  STRICT_ATTEMPTS,
  TITLES,
  type VaultDialect,
  type VaultLaw,
  vaultDialectFor,
  vaultLesson,
} from './vaultLevelsCopy';
import { DRAFTERS } from './vaultLevelsDrafters';

/** Everything about a candidate board that its rung's copy is allowed to claim. */
interface RunFacts {
  /** Edges the canonical run answered from the vault instead of by descending. */
  memoHits: number;
  /** Times the run returned on a yes with edges still unasked. */
  shortCircuits: number;
  /** Deepest the call stack ever got. */
  maxDepth: number;
  /** Descend keys the run pressed. */
  descends: number;
  /** Nodes whose out-list holds a real decision. */
  branchNodes: number;
  /** Every node entered and every edge decided — no branch left unsearched. */
  covered: boolean;
}

function runFacts(level: VaultLevel): RunFacts {
  let state = createState(level);
  let shortCircuits = 0;
  let maxDepth = 0;
  let descends = 0;
  while (!isComplete(state)) {
    if (mustReturn(level, state) && nextEdge(level, state) !== null) shortCircuits += 1;
    const move = canonicalMove(level, state);
    if (!move) break;
    const result = applyMove(level, state, move);
    if (!result.ok) break;
    if (result.kind === 'descend') descends += 1;
    state = result.state;
    maxDepth = Math.max(maxDepth, state.stack.length);
  }
  const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
  return {
    memoHits: Object.values(state.consumed).filter((how) => how === 'memo').length,
    shortCircuits,
    maxDepth,
    descends,
    branchNodes: level.edges.filter((list) => list.length > 1).length,
    covered:
      Object.keys(state.consumed).length === edgeCount &&
      state.colour.every((colour) => colour === 2),
  };
}

/**
 * The shape a rung has to have before its copy is true of it: a DFS rung whose
 * stack never holds two frames is not a DFS rung, and a rung named for the
 * vault has to be a board the recursion really revisits. Enforced on the first
 * two thirds of the draws; a sound board is still accepted after that, and the
 * lesson is then worded from what the board actually does.
 */
function meetsShape(dialect: VaultDialect, index: number, facts: RunFacts): boolean {
  switch (dialect) {
    case 'topo':
    case 'cycle':
      return index === 0 ? facts.descends >= 1 && facts.maxDepth >= 2 : facts.maxDepth >= 3;
    case 'regex':
      // Rung 3 is the short-circuit rung; the rest want the vault read.
      return index === 2 ? facts.shortCircuits >= 1 : index === 0 || facts.memoHits >= 1;
    case 'runlength':
      // Every board small enough for the first two windows is a chain the
      // recursion never revisits, so those rungs ask for a real decision
      // instead and the read rung is moved down the ladder (LAW_ORDER).
      return index >= 2 ? facts.memoHits >= 1 : facts.branchNodes >= 1;
    case 'longest':
    case 'clone-graph':
    case 'clone-list':
      // The same depth rule as topo and cycle — falling through to a bare
      // `true` here let a rung ship with a single descent, which is a lookup
      // table with extra steps, not a recursion. Rung 2 is the one titled for
      // the vault in both ladders, so it also has to be a board the recursion
      // really lands on twice.
      if (index === 0) return facts.descends >= 1 && facts.maxDepth >= 2;
      return facts.maxDepth >= 3 && (index !== 1 || facts.memoHits >= 1);
  }
}

/** The law, worded against the run this very board produces. */
function mechanicFor(law: VaultLaw, mode: VaultMode, facts: RunFacts): string {
  switch (law) {
    case 'reuse':
      if (mode === 'cycle') return MECHANIC_VARIANTS.cycleReuse;
      return facts.memoHits > 0 ? MECHANICS.reuse : MECHANIC_VARIANTS.coldReuse;
    case 'return':
      return mode === 'match' ? MECHANIC_VARIANTS.matchReturn : MECHANICS.return;
    case 'stack':
      // Only longest and match fold a child's return into the parent frame;
      // topo, clone and cycle copy the parent through untouched.
      return mode === 'longest' || mode === 'match' ? MECHANICS.stack : MECHANIC_VARIANTS.flatStack;
    case 'whole':
      if (mode === 'cycle') {
        return facts.covered ? MECHANIC_VARIANTS.cycleWhole : MECHANIC_VARIANTS.cycleWholeEarly;
      }
      if (mode === 'match' && (!facts.covered || facts.shortCircuits > 0)) {
        return MECHANIC_VARIANTS.matchWhole;
      }
      return MECHANICS.whole;
    default:
      return MECHANICS[law];
  }
}

/**
 * One memoized-DFS ladder — this problem's own state graph, in the dialect its
 * recipe names. Every rung is scored by the canonical recursion over it, and a
 * board that recursion cannot settle (or that lies about its answer) is thrown
 * away before it can become a level.
 */
export function buildMemoDfsArcadeLevels(spec: ProblemArcadeSpec): VaultLevel[] {
  const dialect = vaultDialectFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|vault`);
  const step = difficultyStep(spec.difficulty);
  const draft = DRAFTERS[dialect];
  const mode = MODE_OF[dialect];
  // Two rungs drawing the same board is a ladder with a rung missing, so a
  // repeat is redrawn while the stream still has draws to give.
  const seen = new Set<string>();
  const shapeOf = (level: VaultLevel): string =>
    JSON.stringify([level.edges, level.nodes.map((node) => node.label), level.roots]);
  const ladder = LAW_ORDER[dialect].map((law, index) => {
    const level = pickArcadeLevel<VaultLevel>(
      (attempt) => {
        const board = draft(rng, index, step, attempt);
        const reject = (level: VaultLevel): VaultLevel => ({
          ...level,
          par: Number.MAX_SAFE_INTEGER,
        });
        const base: VaultLevel = {
          ...board,
          id: arcadeLevelId(index),
          title: TITLES[dialect][index]!,
          lesson: vaultLesson(spec, index, MECHANICS[law], dialect),
          par: 3,
        };
        if (base.nodes.length > 14 || base.mode !== mode) return reject(base);
        try {
          const run = simulateCanonical(base);
          const scored = { ...base, par: run.actions };
          if (vaultAudit(scored) !== null) return reject(base);
          const facts = runFacts(scored);
          if (attempt < STRICT_ATTEMPTS) {
            if (!meetsShape(dialect, index, facts)) return reject(base);
            if (seen.has(shapeOf(scored))) return reject(base);
          }
          // The lesson is written last, from the run this board really produces,
          // so no rung can claim a vault read or a full sweep it does not have.
          return {
            ...scored,
            lesson: vaultLesson(spec, index, mechanicFor(law, mode, facts), dialect),
          };
        } catch {
          return reject(base);
        }
      },
      PAR_WINDOWS[index]!,
      DRAW_ATTEMPTS,
    );
    seen.add(shapeOf(level));
    return level;
  });
  return ladder;
}

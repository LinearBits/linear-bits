interface OrbitNode {
  id: number;
  label: string;
  next: number;
}

type OrbitPhase = 'rendezvous' | 'locate' | 'done';

export interface OrbitLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
  nodes: readonly OrbitNode[];
  cycleStart: number;
  hint: string;
}

export interface OrbitState {
  phase: OrbitPhase;
  slow: number;
  fast: number;
  rendezvousNode: number | null;
  cycleEntrance: number | null;
  stepCount: number;
  done: boolean;
}

export const LEVEL_IDS = ['oc-01', 'oc-02', 'oc-03', 'oc-04', 'oc-05'] as const;

export const LEVELS: readonly OrbitLevel[] = [
  {
    id: 'oc-01',
    title: 'Orbital Ring',
    objective: 'Collide inside the 3-node loop, then pinpoint the entrance',
    lesson: 'Moving fast at 2x and slow at 1x guarantees a collision inside any finite loop.',
    par: 4,
    nodes: [
      { id: 0, label: 'Head (0)', next: 1 },
      { id: 1, label: 'Node 1', next: 2 },
      { id: 2, label: 'Node 2', next: 3 },
      { id: 3, label: 'Node 3', next: 1 },
    ],
    cycleStart: 1,
    hint: 'Phase 1: fast moves at 2x speed; Phase 2: reset slow to head, both move 1x speed to find entrance.',
  },
  {
    id: 'oc-02',
    title: 'Twin Solar Flare',
    objective: 'Traverse stem and cycle with Floyd detection',
    lesson:
      'Distance from head to entrance equals distance from rendezvous to entrance modulo cycle length.',
    par: 6,
    nodes: [
      { id: 0, label: 'Start (0)', next: 1 },
      { id: 1, label: 'Stem (1)', next: 2 },
      { id: 2, label: 'Gate (2)', next: 3 },
      { id: 3, label: 'Loop (3)', next: 4 },
      { id: 4, label: 'Loop (4)', next: 5 },
      { id: 5, label: 'Loop (5)', next: 2 },
    ],
    cycleStart: 2,
    hint: 'Notice the stem length equals the distance from rendezvous node to cycle entrance.',
  },
  {
    id: 'oc-03',
    title: 'Long Approach Orbit',
    objective: 'Survive extended approaches before loop rendezvous',
    lesson:
      'A long stem delays loop entry, but the 2x speed difference guarantees rapid convergence once inside.',
    par: 6,
    nodes: [
      { id: 0, label: '0', next: 1 },
      { id: 1, label: '1', next: 2 },
      { id: 2, label: '2', next: 3 },
      { id: 3, label: 'Entrance (3)', next: 4 },
      { id: 4, label: 'Loop (4)', next: 5 },
      { id: 5, label: 'Loop (5)', next: 3 },
    ],
    cycleStart: 3,
    hint: 'When stem is long, rendezvous may happen directly at the entrance or inside the loop.',
  },
  {
    id: 'oc-04',
    title: 'Pulsar Vortex',
    objective: 'Track lap counts across large planetary rings',
    lesson:
      'In a larger cycle, fast may complete multiple revolutions before landing on the same node as slow.',
    par: 7,
    nodes: [
      { id: 0, label: '0', next: 1 },
      { id: 1, label: 'Nexus (1)', next: 2 },
      { id: 2, label: '2', next: 3 },
      { id: 3, label: '3', next: 4 },
      { id: 4, label: '4', next: 5 },
      { id: 5, label: '5', next: 6 },
      { id: 6, label: '6', next: 1 },
    ],
    cycleStart: 1,
    hint: 'A large cycle requires multiple revolutions for fast to lap slow.',
  },
  {
    id: 'oc-05',
    title: 'Cosmic Gyre',
    objective: 'Master synchronized entrance hunting',
    lesson:
      'Resetting slow to head converts a cycle detection into exact entrance location in O(N).',
    par: 9,
    nodes: [
      { id: 0, label: '0', next: 1 },
      { id: 1, label: '1', next: 2 },
      { id: 2, label: '2', next: 3 },
      { id: 3, label: '3', next: 4 },
      { id: 4, label: 'Core (4)', next: 5 },
      { id: 5, label: '5', next: 6 },
      { id: 6, label: '6', next: 7 },
      { id: 7, label: '7', next: 8 },
      { id: 8, label: '8', next: 4 },
    ],
    cycleStart: 4,
    hint: 'Both pointers advance synchronized at speed 1 in Phase 2 until they collide at Core (4).',
  },
];

export function createState(_level: OrbitLevel): OrbitState {
  return {
    phase: 'rendezvous',
    slow: 0,
    fast: 0,
    rendezvousNode: null,
    cycleEntrance: null,
    stepCount: 0,
    done: false,
  };
}

export function isDone(state: OrbitState): boolean {
  return state.done;
}

export interface OrbitMoveResult {
  ok: boolean;
  reason?: string;
  nextState: OrbitState;
  phaseChanged?: boolean;
}

export function advanceOrbit(state: OrbitState, level: OrbitLevel): OrbitMoveResult {
  if (state.done) {
    return { ok: false, reason: 'Orbit already solved.', nextState: state };
  }

  const { nodes } = level;

  if (state.phase === 'rendezvous') {
    // Slow moves 1 step
    const nextSlow = nodes[state.slow]!.next;
    // Fast moves 2 steps
    const fastMid = nodes[state.fast]!.next;
    const nextFast = nodes[fastMid]!.next;

    const newStepCount = state.stepCount + 1;

    // Check collision
    if (nextSlow === nextFast) {
      // Collision reached! Transition to locate phase
      const nextState: OrbitState = {
        phase: 'locate',
        slow: 0, // Reset slow to head!
        fast: nextFast, // Fast stays at collision point
        rendezvousNode: nextFast,
        cycleEntrance: null,
        stepCount: newStepCount,
        done: false,
      };
      return {
        ok: true,
        nextState,
        phaseChanged: true,
      };
    }

    const nextState: OrbitState = {
      ...state,
      slow: nextSlow,
      fast: nextFast,
      stepCount: newStepCount,
    };
    return { ok: true, nextState, phaseChanged: false };
  }

  if (state.phase === 'locate') {
    const newStepCount = state.stepCount + 1;

    // Stem 0: the rendezvous is the head, so the pointers already sit on the entrance.
    if (state.slow === state.fast) {
      return {
        ok: true,
        nextState: {
          ...state,
          phase: 'done',
          cycleEntrance: state.slow,
          stepCount: newStepCount,
          done: true,
        },
        phaseChanged: true,
      };
    }

    // Both move 1 step
    const nextSlow = nodes[state.slow]!.next;
    const nextFast = nodes[state.fast]!.next;

    if (nextSlow === nextFast) {
      // Met at cycle entrance!
      const nextState: OrbitState = {
        phase: 'done',
        slow: nextSlow,
        fast: nextFast,
        rendezvousNode: state.rendezvousNode,
        cycleEntrance: nextSlow,
        stepCount: newStepCount,
        done: true,
      };
      return {
        ok: true,
        nextState,
        phaseChanged: true,
      };
    }

    const nextState: OrbitState = {
      ...state,
      slow: nextSlow,
      fast: nextFast,
      stepCount: newStepCount,
    };
    return { ok: true, nextState, phaseChanged: false };
  }

  return { ok: false, reason: 'Unknown orbit state.', nextState: state };
}

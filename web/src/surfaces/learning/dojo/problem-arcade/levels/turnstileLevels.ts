import { countLabel } from '@/lib/utils/plural';
import {
  attendanceStation,
  runStation,
  simulateCanonical,
  type StationShape,
  type TurnstileLevel,
  type TurnstileMode,
} from '@/surfaces/learning/dojo/games/state-machine/engine/turnstile';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'One lane, nothing blocked',
  'The bricked gate',
  'A run that runs out',
  'Two limits, one grid',
  'The whole station',
];

/** Index-for-index with SHAPES below: each line describes the machine that slot runs. */
const MECHANICS = [
  'With one symbol and no bricked gate the fold only moves counts about: nothing is invented, and nothing is lost.',
  'One gate has no exit on the mark it has already spent, so the count standing there is dropped — that drop IS the constraint.',
  'A run of the same mark climbs one gate per repeat, and the gate at the cap has no exit on that mark at all, so a longer run stops being counted.',
  'Two independent limits make a grid of gates: the state is the pair, and the pair is all the constraint has to remember.',
  'Every marked symbol owns its own chain of gates: repeating it climbs that chain until the cap turns the count away, and any other symbol leaves it — for the clean gate, or the foot of its own chain.',
];

const SHAPES: readonly TurnstileMode[] = ['flow', 'block', 'chain', 'grid', 'station'];

/**
 * Calibrated against the authored Turnstile ladder (4, 11, 13, 26, 29 actions),
 * pulled in at the top so a generated total always fits in a single digit: the
 * answer is typed, and a station nobody can add up is not a level.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 9 },
  { min: 5, max: 18 },
  { min: 5, max: 16 },
  { min: 9, max: 18 },
  { min: 9, max: 18 },
];

/**
 * Symbols are read off the marquee, never typed, so any letter is safe — these
 * are simply the ticket kinds a station could stamp. Uppercase keeps them clear
 * of the lowercase control keys the game itself binds.
 */
const MARKS = ['P', 'A', 'L', 'T', 'W', 'G', 'M', 'C', 'S', 'B', 'H', 'K', 'N', 'D', 'U', 'V', 'Y'];

/**
 * One symbol and no bricked gate: the traveller is carried along a short lane,
 * which either absorbs at the end or wraps back round to the first gate.
 *
 * The two lanes remember different things, so they cannot share a label. The
 * absorbing lane really is a running total (its last gate saturating at `n+`),
 * but the wrapping one is a counter modulo `gates` — after the 2nd mark of a
 * two-gate lane the traveller is back in gate 0, which "0 M so far" would call
 * a traveller that has seen none.
 */
function flowShape(mark: string, gates: number, absorbing: boolean): StationShape {
  const last = gates - 1;
  const states = Array.from({ length: gates }, (_, index) => ({
    id: `s${index}`,
    label: absorbing
      ? index === last
        ? `${index}+ ${mark} so far`
        : `${index} ${mark} so far`
      : `${mark} count mod ${gates} = ${index}`,
  }));
  const transitions: StationShape['transitions'] = {};
  states.forEach((gate, index) => {
    transitions[gate.id] = {
      [mark]: index === last ? (absorbing ? `s${last}` : 's0') : `s${index + 1}`,
    };
  });
  return { states, transitions };
}

/**
 * Narrow a station to the alphabet the level actually appends. A level whose
 * fold never types the safe symbol must not carry its column in the table: the
 * board would advertise an exit no step of the game can ever take.
 */
function overAlphabet(shape: StationShape, symbols: string[]): StationShape {
  const transitions: StationShape['transitions'] = {};
  for (const gate of shape.states) {
    const row: Record<string, string | null> = {};
    for (const symbol of symbols) row[symbol] = shape.transitions[gate.id]?.[symbol] ?? null;
    transitions[gate.id] = row;
  }
  return { states: shape.states, transitions };
}

/** Two gates and one hard limit: the second mark has nowhere left to go. */
function blockShape(safe: string, mark: string, resets: boolean): StationShape {
  return {
    states: [
      { id: 'b0', label: `no ${mark} yet` },
      { id: 'b1', label: `one ${mark} spent` },
    ],
    transitions: {
      b0: { [safe]: 'b0', [mark]: 'b1' },
      b1: { [safe]: resets ? 'b0' : 'b1', [mark]: null },
    },
  };
}

/** One problem's own station ladder — its alphabet, its gates, its limits. */
export function buildTurnstileArcadeLevels(spec: ProblemArcadeSpec): TurnstileLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|turnstile`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<TurnstileLevel>(() => {
      // Every draw here is a fixed count, so the three difficulties of one
      // problem walk the same stream and differ only where the sizes below do.
      const marks = rng.shuffle(MARKS).slice(0, 4);
      const [safe, first, second, spare] = [marks[0]!, marks[1]!, marks[2]!, marks[3]!];
      const absorbing = rng.int(0, 1) === 1;
      const resets = rng.int(0, 1) === 1;
      const swapped = rng.int(0, 1) === 1;
      const lane = rng.int(2, 3);
      const jitter = rng.int(0, 2);

      let shape: StationShape;
      let symbols: string[];
      let steps: number;
      if (index === 0) {
        shape = flowShape(first, lane, absorbing);
        symbols = [first];
        steps = 3 + step + jitter;
      } else if (index === 1) {
        shape = blockShape(safe, first, resets);
        symbols = resets ? [safe, first] : [first, safe];
        steps = 2 + step;
      } else if (index === 2) {
        // The cap only teaches anything if the fold walks PAST it: filling the
        // last gate of the run costs `cap` steps, and being turned away there
        // costs one more. Every extra step also multiplies the total, and the
        // player types that total as a single digit — so a deeper chain has to
        // be folded for fewer steps, never more.
        const cap = step === 1 ? 2 : 1;
        shape = runStation(safe, [{ mark: first, cap }]);
        symbols = absorbing ? [safe, first] : [first, safe];
        steps = step === 2 ? 4 : 3;
      } else if (index === 3) {
        // Which axis is the deeper one is what difficulty buys. A third symbol
        // multiplies the count every step, so a three-symbol grid can only be
        // folded twice before the total stops fitting in one digit — and two
        // folds reach exactly the 2x2 corner. Past Easy the neutral symbol goes
        // instead, which buys the third fold that walks the bigger grid; a gate
        // the fold cannot reach is board furniture, not difficulty.
        const absences = step === 2 ? 2 : 1;
        const lates = step === 1 ? 2 : 1;
        const grid = attendanceStation(absences, lates, {
          present: safe,
          absent: swapped ? second : first,
          late: swapped ? first : second,
        });
        symbols = step === 0 ? [safe, first, second] : swapped ? [second, first] : [first, second];
        shape = step === 0 ? grid : overAlphabet(grid, symbols);
        steps = step === 0 ? 2 : 3;
      } else {
        // Two folds reach a gate two deep and no further, so no cap here may
        // pass 2 — and at least one has to be 1, or nothing is ever turned away
        // and the chains never show where they end. The hardest station drops
        // the safe symbol altogether: every symbol then owns a chain, so every
        // symbol is also somebody else's dead end.
        const runs =
          step === 2
            ? [
                { mark: safe, cap: 1 },
                { mark: first, cap: 1 },
                { mark: second, cap: 1 },
              ]
            : [
                { mark: first, cap: 1 },
                { mark: second, cap: 1 + step },
              ];
        const station = runStation(step === 2 ? spare : safe, swapped ? [...runs].reverse() : runs);
        symbols = resets ? [safe, first, second] : [safe, second, first];
        shape = step === 2 ? overAlphabet(station, symbols) : station;
        steps = 2;
      }

      const draft: TurnstileLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Fold ${countLabel(steps, 'step')} through ${countLabel(
          shape.states.length,
          'gate',
        )}, then total the station.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        states: shape.states,
        symbols,
        transitions: shape.transitions,
        steps,
        mode: SHAPES[index]!,
        par: 12,
      };
      try {
        const run = simulateCanonical(draft);
        // The total is typed as digits and every generated one must be a single
        // key, so a station that ends up in double figures is not a level here.
        const total = run.state.counts.reduce((sum, count) => sum + count, 0);
        if (total < 1 || total > 9) return { ...draft, par: Number.MAX_SAFE_INTEGER };
        return { ...draft, par: run.actions };
      } catch {
        // A station the canonical fold cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}

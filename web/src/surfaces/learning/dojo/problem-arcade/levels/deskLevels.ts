import {
  simulateCanonical,
  type DeskLevel,
  type DeskOp,
} from '@/surfaces/learning/dojo/games/design-desk/engine/desk';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Opening shift',
  'The low room opens',
  'Vacancy calls',
  'Full house',
  'The whole shift',
];

const MECHANICS = [
  'An arrival always takes the lowest-numbered free slot: the invariant is the API, not a preference.',
  'A freed low room must be reused before any higher empty — old state feeds every later answer.',
  'A vacancy call is answered by the structure itself: claim a free slot only when one truly exists.',
  'When every slot is taken the only honest answer is a turn-away — a full desk never improvises.',
  'A design problem is one invariant held under every call order — arrivals, leaves, and reads alike.',
];

/** Calibrated against the authored Front Desk ladder (3, 5, 7, 7, 11 calls). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 6 },
  { min: 5, max: 9 },
  { min: 5, max: 10 },
  { min: 6, max: 11 },
  { min: 8, max: 14 },
];

const GUEST_POOL = [
  'Al',
  'Bo',
  'Cy',
  'Di',
  'Ed',
  'Jo',
  'Ki',
  'Lu',
  'Mo',
  'Ny',
  'Oz',
  'Pa',
  'Ru',
  'Sy',
  'Ty',
  'Vi',
  'Wu',
  'Zu',
];

/** Ledger the generator plays against, so every emitted call is answerable. */
interface DeskLedger {
  rooms: (string | null)[];
  ops: DeskOp[];
  names: string[];
  nextName: number;
}

function openLedger(slots: number, rng: ArcadeRng): DeskLedger {
  return {
    rooms: Array.from({ length: slots }, () => null),
    ops: [],
    names: rng.shuffle(GUEST_POOL),
    nextName: 0,
  };
}

function lowestFree(rooms: readonly (string | null)[]): number | null {
  const index = rooms.indexOf(null);
  return index === -1 ? null : index;
}

function pushArrive(ledger: DeskLedger): void {
  const guest = ledger.names[ledger.nextName % ledger.names.length]!;
  ledger.nextName += 1;
  ledger.ops.push({ kind: 'arrive', guest });
  const slot = lowestFree(ledger.rooms);
  // A full desk turns the guest away: the call still lands, the rooms do not change.
  if (slot !== null) ledger.rooms[slot] = guest;
}

function pushLeave(ledger: DeskLedger, rng: ArcadeRng, preferLow: boolean): void {
  const present = ledger.rooms
    .map((room, slot) => (room === null ? -1 : slot))
    .filter((slot) => slot >= 0);
  // Freeing a LOW slot while higher rooms stay occupied is what makes the next
  // arrival prove the invariant instead of just filling in order.
  const slot = preferLow ? present[0]! : rng.pick(present);
  const guest = ledger.rooms[slot]!;
  ledger.rooms[slot] = null;
  ledger.ops.push({ kind: 'leave', guest });
}

function pushVacancy(ledger: DeskLedger): void {
  ledger.ops.push({ kind: 'vacancy' });
}

function slotsFor(index: number, step: number, rng: ArcadeRng): number {
  if (index === 0) return Math.min(6, 3 + step + rng.int(0, 2));
  if (index === 4) return Math.min(6, 4 + rng.int(0, 1) + (step > 1 ? 1 : 0));
  return Math.min(6, 3 + (step > 0 ? 1 : 0) + rng.int(0, 1));
}

/** One front-desk ladder — this problem's own little hotel and call log. */
export function buildDeskArcadeLevels(spec: ProblemArcadeSpec): DeskLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|desk`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<DeskLevel>(() => {
      const slots = slotsFor(index, step, rng);
      const ledger = openLedger(slots, rng);
      if (index === 0) {
        // Arrivals in order, nothing in the way — the arrival count draws
        // independently of the desk size so same-difficulty problems open on
        // visibly different boards, not just different guest names.
        const arrivals = rng.int(3, slots);
        for (let i = 0; i < arrivals; i += 1) pushArrive(ledger);
      } else if (index === 1) {
        // A low room frees mid-stream and must be reused before higher empties.
        const fill = Math.max(2, rng.int(2, slots - 1));
        for (let i = 0; i < fill; i += 1) pushArrive(ledger);
        const pairs = 1 + rng.int(0, 1) + (step > 0 ? 1 : 0);
        for (let pair = 0; pair < pairs; pair += 1) {
          // The first freed room is always a LOW one (the rung's lesson);
          // later pairs free any room, so the call log differs per problem.
          pushLeave(ledger, rng, pair === 0);
          pushArrive(ledger);
        }
      } else if (index === 2) {
        // Vacancy reads between writes: the shelf answers, never the clerk.
        const fill = rng.int(2, Math.min(slots, 4));
        const checks = rng.int(2, 3);
        pushArrive(ledger);
        pushVacancy(ledger);
        for (let i = 1; i < fill; i += 1) pushArrive(ledger);
        if (checks > 2) pushVacancy(ledger);
        pushLeave(ledger, rng, false);
        pushVacancy(ledger);
        pushArrive(ledger);
      } else if (index === 3) {
        // Fill to the brim, then arrivals that can only be turned away.
        for (let i = 0; i < slots; i += 1) pushArrive(ledger);
        pushArrive(ledger);
        pushLeave(ledger, rng, false);
        pushArrive(ledger);
        if (step > 1 || rng.int(0, 1) === 1) pushArrive(ledger);
      } else {
        // The whole shift: every call kind, in a stream the ledger keeps honest.
        const total = rng.int(9, 13);
        const fill = Math.min(slots, 2 + rng.int(1, 2));
        for (let i = 0; i < fill; i += 1) pushArrive(ledger);
        pushVacancy(ledger);
        pushLeave(ledger, rng, true);
        pushArrive(ledger);
        // Two guards keep every call a decision: a vacancy never repeats on
        // unchanged state, and a full-desk turn-away is followed by a leave
        // instead of a run of identical no-decision rejections.
        let turnedAway = false;
        while (ledger.ops.length < total) {
          const occupied = ledger.rooms.filter((room) => room !== null).length;
          const lastKind = ledger.ops[ledger.ops.length - 1]!.kind;
          const roll = rng.int(0, 9);
          if (turnedAway && occupied > 0) {
            pushLeave(ledger, rng, false);
            turnedAway = false;
          } else if (roll < 5 || (roll >= 8 && lastKind === 'vacancy')) {
            turnedAway = occupied === slots;
            pushArrive(ledger);
          } else if (roll < 8 && occupied > 0) {
            pushLeave(ledger, rng, false);
          } else if (lastKind !== 'vacancy') {
            pushVacancy(ledger);
          } else {
            turnedAway = occupied === slots;
            pushArrive(ledger);
          }
        }
      }
      const draft: DeskLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Answer ${countLabel(ledger.ops.length, 'front-desk call')} without breaking the lowest-free rule.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        slots,
        ops: ledger.ops,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A call log the canonical clerk cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}

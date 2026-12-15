import type { MemoryRoomInference } from './roomSpec';

export const MEMORY_ROOM_INFERENCE_HUMAN_LIMITS: Readonly<
  Record<string, { minimum: number; maximum?: number }>
> = {
  'aged-wait': { minimum: 1, maximum: 1 },
  'cache-carrier': { minimum: 1, maximum: 2 },
  'shared-result': { minimum: 2, maximum: 3 },
  'lazy-work': { minimum: 2, maximum: 3 },
  'shared-handle': { minimum: 2, maximum: 3 },
  'undo-checkpoint': { minimum: 1, maximum: 3 },
  'stale-answer': { minimum: 1, maximum: 3 },
  'circular-wait': { minimum: 2, maximum: 3 },
  'producer-backpressure': { minimum: 2, maximum: 3 },
  'idempotent-press': { minimum: 1, maximum: 3 },
  'independent-copy': { minimum: 1, maximum: 3 },
  'consumed-token': { minimum: 1, maximum: 3 },
  'pigeonhole-overflow': { minimum: 3, maximum: 3 },
  'signature-collision': { minimum: 1, maximum: 3 },
  'local-recompute': { minimum: 1, maximum: 3 },
  'dangling-handle': { minimum: 1, maximum: 3 },
  'saturated-bound': { minimum: 1, maximum: 3 },
  'partial-batch': { minimum: 1, maximum: 3 },
  'overlap-correction': { minimum: 1, maximum: 3 },
  'conserved-transfer': { minimum: 1, maximum: 3 },
  'all-results-join': { minimum: 1, maximum: 3 },
  'exclusive-access': { minimum: 2, maximum: 3 },
  'order-matters': { minimum: 1, maximum: 3 },
  'fallback-tool': { minimum: 1, maximum: 3 },
  'deadline-stop': { minimum: 1, maximum: 3 },
  'propagation-lag': { minimum: 2, maximum: 3 },
};

export function parseMemoryRoomInferences(
  value: unknown,
  context: {
    roomId: string;
    cast: readonly string[];
    inferenceIds: ReadonlySet<string>;
    humanIds: ReadonlySet<string>;
  },
): readonly MemoryRoomInference[] | undefined {
  const fail = (reason: string): never => {
    throw new Error(`${context.roomId}: inferences ${reason}`);
  };
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 1) return fail('must be an array of zero or one cue');
  return value.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('cue must be an object');
    const cue = raw as Record<string, unknown>;
    if (
      Object.keys(cue).some(
        (key) => !['id', 'evidence', 'consequence', 'participants'].includes(key),
      )
    ) {
      return fail('cue contains an unknown field');
    }
    if (typeof cue.id !== 'string' || !context.inferenceIds.has(cue.id)) {
      return fail(`contains an unknown cue id ${String(cue.id)}`);
    }
    if (typeof cue.evidence !== 'string' || !cue.evidence.trim())
      return fail('evidence must be nonempty text');
    if (typeof cue.consequence !== 'string' || !cue.consequence.trim())
      return fail('consequence must be nonempty text');
    if (!Array.isArray(cue.participants) || cue.participants.length === 0) {
      return fail('participants must be a nonempty array');
    }
    const participants: string[] = [];
    for (const participant of cue.participants) {
      if (typeof participant !== 'string' || participants.includes(participant)) {
        return fail('participants must be unique canonical ids');
      }
      if (participant === 'cache-carrier-dog') {
        if (cue.id !== 'cache-carrier')
          return fail('the carrier dog belongs only to cache-carrier');
      } else if (!context.humanIds.has(participant) || !context.cast.includes(participant)) {
        return fail(`participant ${participant} must be a canonical human in cast`);
      }
      participants.push(participant);
    }
    if (cue.id === 'cache-carrier' && !participants.includes('cache-carrier-dog')) {
      return fail('cache-carrier requires its dog participant');
    }
    const limits = Object.hasOwn(MEMORY_ROOM_INFERENCE_HUMAN_LIMITS, cue.id)
      ? MEMORY_ROOM_INFERENCE_HUMAN_LIMITS[cue.id]
      : undefined;
    if (!limits) return fail(`cue ${cue.id} has no canonical human participant limits`);
    const humanCount = participants.filter((participant) =>
      context.humanIds.has(participant),
    ).length;
    if (humanCount < limits.minimum) {
      return fail(`${cue.id} requires at least ${limits.minimum} human participant(s)`);
    }
    if (limits.maximum !== undefined && humanCount > limits.maximum) {
      return fail(`${cue.id} permits at most ${limits.maximum} human participant(s)`);
    }
    return {
      id: cue.id,
      evidence: cue.evidence,
      consequence: cue.consequence,
      participants,
    };
  });
}

import { isRecord } from '@/lib/utils/isRecord';
export type PremiumActionIntent =
  | Readonly<{ kind: 'open-problem'; itemId: string }>
  | Readonly<{ kind: 'open-memory-room'; itemId: string }>
  | Readonly<{
      kind: 'compare-memory-room';
      itemId: string;
      compareItemId: string;
      view: 'room' | 'code';
    }>
  | Readonly<{ kind: 'open-alternative-solution'; itemId: string }>
  | Readonly<{ kind: 'start-debug-trace'; itemId: string }>
  | Readonly<{
      kind: 'printable-pack';
      planId: string;
      pack: 'plan' | 'problems' | 'cheat-sheet';
    }>
  | Readonly<{ kind: 'start-timed-assessment'; planId: string }>;

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | null {
  return isRecord(value) ? (value as JsonRecord) : null;
}

function exactKeys(value: JsonRecord, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function identifier(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(clean) ? clean : null;
}

/** Runtime boundary for the only actions checkout may replay. */
export function normalizePremiumActionIntent(value: unknown): PremiumActionIntent | null {
  const intent = record(value);
  if (!intent || typeof intent.kind !== 'string') return null;
  switch (intent.kind) {
    case 'open-problem':
    case 'open-memory-room':
    case 'open-alternative-solution':
    case 'start-debug-trace': {
      if (!exactKeys(intent, ['kind', 'itemId'])) return null;
      const itemId = identifier(intent.itemId);
      return itemId ? { kind: intent.kind, itemId } : null;
    }
    case 'compare-memory-room': {
      if (!exactKeys(intent, ['kind', 'itemId', 'compareItemId', 'view'])) return null;
      const itemId = identifier(intent.itemId);
      const compareItemId = identifier(intent.compareItemId);
      const view = intent.view;
      return itemId && compareItemId && (view === 'room' || view === 'code')
        ? { kind: intent.kind, itemId, compareItemId, view }
        : null;
    }
    case 'printable-pack': {
      if (!exactKeys(intent, ['kind', 'planId', 'pack'])) return null;
      const planId = identifier(intent.planId);
      const pack = intent.pack;
      return planId && (pack === 'plan' || pack === 'problems' || pack === 'cheat-sheet')
        ? { kind: intent.kind, planId, pack }
        : null;
    }
    case 'start-timed-assessment': {
      if (!exactKeys(intent, ['kind', 'planId'])) return null;
      const planId = identifier(intent.planId);
      return planId ? { kind: intent.kind, planId } : null;
    }
    default:
      return null;
  }
}

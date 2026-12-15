// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type State = { status: string; data: unknown; reason: string | null };

const { pacing, payloads, stats } = vi.hoisted(() => ({
  pacing: { current: { status: 'idle', data: null, reason: null } as State },
  payloads: [] as unknown[],
  stats: { current: {} as Record<string, unknown> },
}));

vi.mock('@/hooks/useMlInsight', () => ({
  useMlInsight: (_module: string, payload: unknown) => {
    payloads.push(payload);
    return pacing.current;
  },
}));
vi.mock('@/store/persistence/progress', () => ({ useProgressStats: () => stats.current }));
vi.mock('@/lib/content/itemAliases', () => ({ canonicalItemId: (id: string) => id }));

import { PlanPacingLine, planPacingPayload, planPacingText } from './PlanPacingLine';

const START = '2026-10-01T00:00:00.000Z';
const SAVED = '2026-10-20T00:00:00.000Z';

const result = (overrides: Record<string, unknown> = {}) => ({
  items_per_week: 4.4,
  remaining: 6,
  eta_date: '2026-11-20',
  eta_p10_date: null,
  eta_p90_date: null,
  p_on_track: null,
  status: 'on_track',
  ...overrides,
});

describe('PlanPacingLine', () => {
  beforeEach(() => {
    payloads.length = 0;
    stats.current = { a: { runPassedAt: Date.parse('2026-10-05T00:00:00.000Z') } };
    pacing.current = { status: 'idle', data: null, reason: null };
  });

  it('renders the pace line when the model answers', () => {
    pacing.current = { status: 'ready', data: result(), reason: null };
    render(
      <PlanPacingLine
        startedAt={START}
        updatedAt={SAVED}
        itemIds={['a', 'b', 'c']}
        completed={new Set(['a'])}
        excluded={new Set()}
      />,
    );
    expect(screen.getByText(/^On pace · ~4\/week · done by /)).toBeTruthy();
    expect(payloads.at(-1)).toMatchObject({
      total_items: 3,
      completed_at: ['2026-10-05T00:00:00.000Z'],
      started_at: START,
    });
  });

  it('renders the pace for the no-target-date answer the model actually gives', () => {
    pacing.current = {
      status: 'ready',
      data: result({ status: 'unknown', items_per_week: 2.2 }),
      reason: null,
    };
    render(
      <PlanPacingLine
        startedAt={START}
        updatedAt={SAVED}
        itemIds={['a', 'b', 'c']}
        completed={new Set(['a'])}
        excluded={new Set()}
      />,
    );
    expect(screen.getByText(/^~2\/week · done by /)).toBeTruthy();
  });

  it('renders nothing while unavailable or once done', () => {
    pacing.current = { status: 'unavailable', data: null, reason: 'plan' };
    const props = {
      startedAt: START,
      updatedAt: SAVED,
      itemIds: ['a'],
      completed: new Set<string>(),
      excluded: new Set<string>(),
    };
    const { container, rerender } = render(<PlanPacingLine {...props} />);
    expect(container.firstChild).toBeNull();

    pacing.current = { status: 'ready', data: result({ status: 'done' }), reason: null };
    rerender(<PlanPacingLine {...props} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('planPacingPayload', () => {
  it('dates completions by solve time, then the last save, leaving out pre-plan solves', () => {
    const payload = planPacingPayload({
      startedAt: START,
      updatedAt: SAVED,
      itemIds: ['early', 'solved', 'undated', 'locked', 'todo'],
      completed: new Set(['early', 'solved', 'undated', 'locked']),
      excluded: new Set(['locked']),
      statFor: (id) =>
        ({
          early: { lastAttemptAt: Date.parse('2026-09-01T00:00:00.000Z') },
          solved: { runPassedAt: Date.parse('2026-10-10T00:00:00.000Z') },
        })[id] as never,
      today: '2026-11-02',
    });
    expect(payload).toEqual({
      total_items: 3,
      completed_at: ['2026-10-10T00:00:00.000Z', SAVED],
      started_at: START,
      today: '2026-11-02',
    });
  });

  it('does not count problems solved months before the plan as day-one plan work', () => {
    const old = Date.parse('2026-06-01T00:00:00.000Z');
    const ids = Array.from({ length: 10 }, (_, i) => `p${i}`);
    const payload = planPacingPayload({
      startedAt: START,
      updatedAt: SAVED,
      itemIds: ids,
      // p0..p2 were solved long ago; p3 in the plan; the rest are open.
      completed: new Set(['p0', 'p1', 'p2', 'p3']),
      excluded: new Set(),
      statFor: (id) =>
        (id === 'p3'
          ? { runPassedAt: Date.parse('2026-10-08T00:00:00.000Z') }
          : ['p0', 'p1', 'p2'].includes(id)
            ? { runPassedAt: old }
            : undefined) as never,
      today: '2026-11-02',
    });
    expect(payload?.total_items).toBe(7);
    expect(payload?.completed_at).toEqual(['2026-10-08T00:00:00.000Z']);
  });

  it('asks nothing when every completion predates the plan', () => {
    expect(
      planPacingPayload({
        startedAt: START,
        updatedAt: SAVED,
        itemIds: ['a', 'b'],
        completed: new Set(['a']),
        excluded: new Set(),
        statFor: () => ({ runPassedAt: Date.parse('2026-06-01T00:00:00.000Z') }) as never,
        today: '2026-11-02',
      }),
    ).toBeNull();
  });

  it('does not ask before the first completion: the answer would be the population prior', () => {
    expect(
      planPacingPayload({
        startedAt: START,
        updatedAt: SAVED,
        itemIds: ['a', 'b'],
        completed: new Set(['b']),
        excluded: new Set(['b']),
        statFor: () => undefined,
        today: '2026-11-02',
      }),
    ).toBeNull();
  });

  it('skips plans without a usable start or reachable items', () => {
    const base = {
      updatedAt: SAVED,
      completed: new Set<string>(),
      statFor: () => undefined,
      today: '2026-11-02',
    };
    expect(
      planPacingPayload({ ...base, startedAt: 'bad', itemIds: ['a'], excluded: new Set() }),
    ).toBeNull();
    expect(
      planPacingPayload({ ...base, startedAt: START, itemIds: ['a'], excluded: new Set(['a']) }),
    ).toBeNull();
  });
});

describe('planPacingText', () => {
  it('formats rate and status', () => {
    expect(
      planPacingText(result({ status: 'behind', items_per_week: 0.5, eta_date: null }) as never),
    ).toBe('Behind pace · ~0.5/week');
    expect(planPacingText(null)).toBeNull();
    expect(planPacingText(result({ status: 'done' }) as never)).toBeNull();
  });

  it('still shows pace and finish when there is no target date (status unknown)', () => {
    // The plan payload never carries target_date, so this is what the model answers.
    expect(
      planPacingText(
        result({ status: 'unknown', items_per_week: 0.5753, eta_date: '2027-02-20' }) as never,
      ),
    ).toMatch(/^~0\.6\/week · done by \S+/);
    expect(
      planPacingText(
        result({ status: 'unknown', items_per_week: Number.NaN, eta_date: null }) as never,
      ),
    ).toBeNull();
  });

  it('never prints a zero rate for a near-dormant plan', () => {
    expect(
      planPacingText(
        result({ status: 'unknown', items_per_week: 0.0378, eta_date: null }) as never,
      ),
    ).toBe('~<0.1/week');
  });
});

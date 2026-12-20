import { describe, expect, it } from 'vitest';
import { draftOf, readDraft } from './seatPriceDraft';

const draft = { amount: '17', minSeats: '2', capSeats: '100', active: true };

describe('seat price draft', () => {
  it('turns typed dollars into exact cents', () => {
    expect(readDraft({ ...draft, amount: '19.99' }, 'usd')).toEqual({
      price: {
        unit_cents: 1999,
        currency: 'usd',
        min_seats: 2,
        price_cap_seats: 100,
        active: true,
      },
    });
  });

  it.each([
    [{ amount: '' }, /price of at least/],
    [{ amount: '0.10' }, /price of at least/],
    [{ amount: '1,700' }, /price of at least/],
    [{ minSeats: '0' }, /minimum/],
    [{ capSeats: '1' }, /at or above the minimum/],
    [{ capSeats: '10.5' }, /at or above the minimum/],
  ])('refuses %j', (patch, reason) => {
    const read = readDraft({ ...draft, ...patch }, 'usd');
    expect('problem' in read && read.problem).toMatch(reason);
  });

  it('round-trips a saved price', () => {
    const saved = {
      interval: 'month',
      unit_cents: 1750,
      currency: 'usd',
      min_seats: 2,
      price_cap_seats: 100,
      active: false,
      stripe_price_id: '',
      updated_at: '2026-12-20T00:00:00Z',
    };
    expect(readDraft(draftOf(saved), 'usd')).toEqual({
      price: {
        unit_cents: 1750,
        currency: 'usd',
        min_seats: 2,
        price_cap_seats: 100,
        active: false,
      },
    });
  });
});

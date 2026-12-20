import { describe, expect, it } from 'vitest';
import { clampSeats, seatPriceLine, seatQuote } from './seatQuote';

const price = {
  interval: 'month',
  unit_cents: 1700,
  currency: 'usd',
  min_seats: 2,
  price_cap_seats: 100,
};

describe('seatQuote', () => {
  it('charges per person below the cap', () => {
    expect(seatQuote(price, 10)).toEqual({
      totalCents: 17_000,
      capped: false,
      perPersonCents: 1700,
    });
  });

  it.each([100, 101, 5000])('charges the same total for %i people once the cap is reached', (n) => {
    const quote = seatQuote(price, n);
    expect(quote.totalCents).toBe(170_000);
    expect(quote.capped).toBe(true);
  });

  it('states the price and the most a company pays', () => {
    expect(seatPriceLine(price)).toBe('$17 per person per month, never more than $1,700 per month');
  });

  it('keeps a typed seat count sellable', () => {
    expect(clampSeats(Number(''), 2)).toBe(2);
    expect(clampSeats(Number('abc'), 2)).toBe(2);
    expect(clampSeats(7.6, 2)).toBe(8);
    expect(clampSeats(9e9, 2)).toBe(100_000);
  });
});

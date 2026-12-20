import type { SeatPriceInput, StaffSeatPrice } from './companiesApi';

/** A seat price as typed: amounts in dollars, counts as text. */
export interface SeatPriceDraft {
  amount: string;
  minSeats: string;
  capSeats: string;
  active: boolean;
}

export function draftOf(price: StaffSeatPrice): SeatPriceDraft {
  return {
    amount: (price.unit_cents / 100).toFixed(2).replace(/\.00$/, ''),
    minSeats: String(price.min_seats),
    capSeats: String(price.price_cap_seats),
    active: price.active,
  };
}

function wholeNumber(text: string): number {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN;
}

/** The price to save, or why the typed values cannot be one. */
export function readDraft(
  draft: SeatPriceDraft,
  currency: string,
): { price: SeatPriceInput } | { problem: string } {
  const amount = draft.amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) < 0.5) {
    return { problem: 'Enter a price of at least 0.50.' };
  }
  const min = wholeNumber(draft.minSeats);
  const cap = wholeNumber(draft.capSeats);
  if (!(min >= 1)) return { problem: 'Enter a minimum of at least 1 person.' };
  if (!(cap >= min)) {
    return { problem: 'The price has to stop rising at or above the minimum.' };
  }
  return {
    price: {
      unit_cents: Math.round(Number(amount) * 100),
      currency,
      min_seats: min,
      price_cap_seats: cap,
      active: draft.active,
    },
  };
}

export function money(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

import type { Company, SeatPrice } from '@/platform/api/enterpriseApi';
import { formatAmount } from '../catalog/pricingCatalog';

const MAX_SEATS = 100_000;

export interface SeatQuote {
  totalCents: number;
  /** The total has stopped rising: everyone else joins at no extra cost. */
  capped: boolean;
  /** What one person works out to, which keeps falling past the cap. */
  perPersonCents: number;
}

export function seatQuote(
  price: Pick<SeatPrice, 'unit_cents' | 'price_cap_seats'>,
  seats: number,
): SeatQuote {
  const people = Math.max(1, seats);
  const totalCents = Math.min(people, price.price_cap_seats) * price.unit_cents;
  return {
    totalCents,
    capped: people >= price.price_cap_seats,
    perPersonCents: Math.round(totalCents / people),
  };
}

export function perInterval(interval: string): string {
  return interval === 'year' ? 'per year' : 'per month';
}

export function clampSeats(seats: number, minSeats: number): number {
  if (!Number.isFinite(seats)) return minSeats;
  return Math.min(MAX_SEATS, Math.max(minSeats, Math.round(seats)));
}

/** "$17 per person per month, never more than $1,700 per month". */
export function seatPriceLine(price: SeatPrice): string {
  const cap = formatAmount(price.unit_cents * price.price_cap_seats, price.currency);
  const each = formatAmount(price.unit_cents, price.currency);
  return `${each} per person ${perInterval(price.interval)}, never more than ${cap} ${perInterval(price.interval)}`;
}

export function companyTotalLabel(company: Company): string {
  const quote = seatQuote(company, company.seats);
  return `${formatAmount(quote.totalCents, company.currency)} ${perInterval(company.interval)}`;
}

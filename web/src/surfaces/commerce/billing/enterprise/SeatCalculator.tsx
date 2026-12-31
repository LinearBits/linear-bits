import { Button, Field, TextInput } from '@linearbits/design';
import type { SeatPrice } from '@/platform/api/enterpriseApi';
import { cn } from '@/lib/utils/cn';
import { formatAmount } from '../catalog/pricingCatalog';
import { clampSeats, perInterval, seatQuote } from './seatQuote';

const QUICK_SEATS = [5, 10, 25, 50];

function quickSeats(price: SeatPrice): number[] {
  const fits = QUICK_SEATS.filter(
    (seats) => seats >= price.min_seats && seats < price.price_cap_seats,
  );
  return [...fits, price.price_cap_seats];
}

export function SeatCalculator({
  prices,
  price,
  seats,
  error,
  onInterval,
  onSeats,
}: {
  prices: readonly SeatPrice[];
  price: SeatPrice;
  seats: string;
  error?: string | undefined;
  onInterval: (interval: string) => void;
  onSeats: (seats: string) => void;
}) {
  const people = clampSeats(Number(seats), price.min_seats);
  const quote = seatQuote(price, people);
  const capTotal = formatAmount(price.unit_cents * price.price_cap_seats, price.currency);

  return (
    <div className="grid gap-5">
      {prices.length > 1 ? (
        <fieldset>
          <legend className="text-xs font-medium text-ink3">Billing</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {prices.map((option) => (
              <label
                key={option.interval}
                className={cn(
                  'inline-flex min-h-9 cursor-pointer items-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/70 pointer-coarse:min-h-11',
                  option.interval === price.interval
                    ? 'border-accent bg-accent/10 text-ink'
                    : 'border-border-control bg-control text-ink2 hover:border-border-control-hover',
                )}
              >
                <input
                  type="radio"
                  name="enterprise-interval"
                  className="sr-only"
                  checked={option.interval === price.interval}
                  onChange={() => onInterval(option.interval)}
                />
                {option.interval === 'year' ? 'Yearly' : 'Monthly'}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-2">
        <Field
          label="How many people?"
          hint={`At least ${price.min_seats.toLocaleString()}. You can change this later.`}
          error={error}
        >
          <TextInput
            type="number"
            inputMode="numeric"
            min={price.min_seats}
            value={seats}
            onChange={(event) => onSeats(event.target.value)}
            onBlur={() => {
              const trimmed = seats.trim();
              const parsed = trimmed === '' ? NaN : Number(trimmed);
              if (Number.isInteger(parsed) && parsed >= price.min_seats && parsed <= 100_000) {
                onSeats(String(clampSeats(parsed, price.min_seats)));
              }
            }}
            className="max-w-40 text-base tabular-nums pointer-coarse:min-h-11"
          />
        </Field>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common team sizes">
          {quickSeats(price).map((option) => (
            <Button
              key={option}
              variant={people === option ? 'outline' : 'quiet'}
              size="sm"
              aria-pressed={people === option}
              className="tabular-nums pointer-coarse:min-h-11"
              onClick={() => onSeats(String(option))}
            >
              {option === price.price_cap_seats
                ? `${option.toLocaleString()} or more`
                : option.toLocaleString()}
            </Button>
          ))}
        </div>
      </div>

      <div className="border-t border-border-muted pt-4" aria-live="polite" aria-atomic="true">
        <p className="text-3xl font-semibold tracking-tight text-ink tabular-nums">
          {formatAmount(quote.totalCents, price.currency)}{' '}
          <span className="text-sm font-normal text-ink3">{perInterval(price.interval)}</span>
        </p>
        <p className="mt-1.5 text-pretty text-sm text-ink2">
          {quote.capped
            ? `This is the most you pay. Add as many people as you like for ${capTotal} ${perInterval(price.interval)}.`
            : `${people.toLocaleString()} people at ${formatAmount(price.unit_cents, price.currency)} each. From ${price.price_cap_seats.toLocaleString()} people on, the price stays at ${capTotal}.`}
        </p>
      </div>
    </div>
  );
}

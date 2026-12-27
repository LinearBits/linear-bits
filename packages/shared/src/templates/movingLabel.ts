import { resolveDynamicValue, type TemplateFormatOptions } from './format';
import type { TemplateOption, TemplateVariable } from './types';

const UNITS: Readonly<Record<string, string>> = {
  d: 'day',
  b: 'working day',
  w: 'week',
  m: 'month',
  y: 'year',
};
const MONTHS_IN: Readonly<Record<string, number>> = { month: 1, quarter: 3, year: 12 };

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** `a week`, `3 working days`: seven and fourteen days are said as weeks. */
function span(amount: number, unit: string): string {
  const weeks = unit === 'd' && (amount === 7 || amount === 14);
  const count = weeks ? amount / 7 : amount;
  const word = weeks ? 'week' : (UNITS[unit] ?? unit);
  if (count === 1 && !word.endsWith('day')) return `${word === 'hour' ? 'an' : 'a'} ${word}`;
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

const fromNow = (amount: number, unit: string) =>
  amount < 0 ? `${capital(span(-amount, unit))} ago` : `In ${span(amount, unit)}`;

function dayLabel(amount: number, unit: string): string {
  if (amount === 0) return 'Today';
  if (unit === 'd' && amount === 1) return 'Tomorrow';
  if (unit === 'd' && amount === -1) return 'Yesterday';
  return fromNow(amount, unit);
}

/** How many whole periods an offset moves; undefined when it is only part of one. */
function periodsMoved(period: string, amount: number, unit: string): number | undefined {
  const months = MONTHS_IN[period];
  let moved = Number.NaN;
  if (amount === 0) moved = 0;
  else if (!months) moved = unit === 'w' ? amount : unit === 'd' ? amount / 7 : Number.NaN;
  else if (unit === 'm' || unit === 'y') moved = (amount * (unit === 'y' ? 12 : 1)) / months;
  return Number.isInteger(moved) ? moved : undefined;
}

function periodLabel(period: string, edge: string | undefined, amount: number, unit: string) {
  const moved = periodsMoved(period, amount, unit);
  if (moved === 0) return edge ? `${edge} of ${period}` : `This ${period}`;
  if (moved === 1) return edge ? `${edge} of next ${period}` : `Next ${period}`;
  if (moved === -1) return edge ? `${edge} of last ${period}` : `Last ${period}`;
  if (!edge) return undefined;
  const away = span(Math.abs(amount), unit);
  return `${edge} of ${period}, ${away} ${amount < 0 ? 'ago' : 'from now'}`;
}

/** What a moving value is called on a button: `@today+7d` is "In a week". Undefined for any other value. */
export function movingValueLabel(
  value: string,
  options: TemplateFormatOptions = {},
): string | undefined {
  const resolved = resolveDynamicValue(value, options);
  if (resolved === value) return undefined;
  const timed = /^(@.+)T(\d\d:\d\d)$/.exec(value);
  if (timed) {
    const day = movingValueLabel(timed[1] ?? '', options);
    return `${day ?? resolved.slice(0, 10)} at ${(timed[2] ?? '').replace(/^0/, '')}`;
  }
  if (value === '@tomorrow') return 'Tomorrow';
  const next = /^@next:(.+)$/i.exec(value);
  if (next) return `Next ${capital((next[1] ?? '').toLowerCase())}`;
  const clock = /^@now([+-]\d+)?$/.exec(value);
  if (clock) {
    const minutes = Number(clock[1] ?? 0);
    if (minutes === 0) return 'Now';
    return minutes % 60 === 0 ? fromNow(minutes / 60, 'hour') : fromNow(minutes, 'minute');
  }
  const parts = /^@(today|week|month|quarter|year)(Start|End)?(?:([+-]\d+)([dbwmy]))?$/.exec(value);
  const [, period = '', edge, offset = '0', unit = 'd'] = parts ?? [];
  if (period === 'today') return dayLabel(Number(offset), unit);
  return periodLabel(period, edge, Number(offset), unit) ?? resolved;
}

/** An option as it is shown and written: moving values worked out, and never their code as a name. */
export function readyOption(option: TemplateOption, options: TemplateFormatOptions = {}) {
  const name = option.label ?? option.value;
  return {
    value: resolveDynamicValue(option.value, options),
    label: movingValueLabel(name, options) ?? name,
  };
}

/** The only answers of a `choice`, ready to show. */
export function variableChoices(
  variable: Pick<TemplateVariable, 'options'>,
  options: TemplateFormatOptions = {},
): { readonly value: string; readonly label: string }[] {
  return (variable.options ?? []).map((option) => readyOption(option, options));
}

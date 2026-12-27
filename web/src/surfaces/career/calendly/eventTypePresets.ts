/** Places guests recognize; each is used exactly as written. */
const PLACE_PRESETS: readonly string[] = [
  'Google Meet',
  'Zoom',
  'Microsoft Teams',
  'Phone call. I will ring the number you give.',
];

const MAX_PLACES = 6;

/** The places this person's event types already use, most used first. */
export function knownPlaces(eventTypes: readonly { readonly location: string }[]): string[] {
  const counts = new Map<string, number>();
  for (const { location } of eventTypes) {
    const place = location.trim();
    if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([place]) => place);
}

export function placeChoices(places: readonly string[]): string[] {
  return [...new Set([...places, ...PLACE_PRESETS])].slice(0, MAX_PLACES);
}

export interface BookingRules {
  readonly bufferBeforeMin: number;
  readonly bufferAfterMin: number;
  readonly minNoticeMin: number;
  readonly maxAdvanceDays: number;
}

export interface BookingRulesPreset {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly rules: BookingRules;
}

export const BOOKING_RULES_PRESETS: readonly BookingRulesPreset[] = [
  {
    id: 'back-to-back',
    label: 'Back to back',
    hint: 'No gaps, 1 hour of notice. For office hours and short calls.',
    rules: { bufferBeforeMin: 0, bufferAfterMin: 0, minNoticeMin: 60, maxAdvanceDays: 14 },
  },
  {
    id: 'breathing-room',
    label: 'Breathing room',
    hint: '5 minutes before, 10 after, 4 hours of notice. For most meetings.',
    rules: { bufferBeforeMin: 5, bufferAfterMin: 10, minNoticeMin: 240, maxAdvanceDays: 30 },
  },
  {
    id: 'time-to-prepare',
    label: 'Time to prepare',
    hint: '15 minutes on each side, a day of notice. For interviews and demos.',
    rules: { bufferBeforeMin: 15, bufferAfterMin: 15, minNoticeMin: 1440, maxAdvanceDays: 45 },
  },
  {
    id: 'travel-time',
    label: 'Travel time',
    hint: '45 minutes on each side, two days of notice. For visits.',
    rules: { bufferBeforeMin: 45, bufferAfterMin: 45, minNoticeMin: 2880, maxAdvanceDays: 60 },
  },
  {
    id: 'plan-ahead',
    label: 'Plan far ahead',
    hint: 'A week of notice, open for six months. For workshops and events.',
    rules: { bufferBeforeMin: 30, bufferAfterMin: 30, minNoticeMin: 10080, maxAdvanceDays: 180 },
  },
];

export const matchesRules = (form: BookingRules, rules: BookingRules) =>
  form.bufferBeforeMin === rules.bufferBeforeMin &&
  form.bufferAfterMin === rules.bufferAfterMin &&
  form.minNoticeMin === rules.minNoticeMin &&
  form.maxAdvanceDays === rules.maxAdvanceDays;

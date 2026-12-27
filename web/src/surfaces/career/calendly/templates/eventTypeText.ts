import type { EventTypePayload } from './eventTypeTemplates';

export function eventTypeMinutes({ length, durationMinutes }: EventTypePayload): number {
  const minutes = Number(length);
  return Number.isInteger(minutes) && minutes >= 5 ? minutes : durationMinutes;
}

/** A location that is only a blank: left empty, the booking page shows no place at all. */
export const placeOrNothing = (location: string): string =>
  location.replace(/^\s*\{\{\s*([\w.-]+)\s*\}\}\s*$/, '{{#if $1}}{{$1}}{{/if}}');

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hourText = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return rest === 0 ? hourText : `${hourText} ${rest} min`;
}

/** "4 hours", "2 days": notice and gaps in the largest unit that fits. */
export function spanText(minutes: number): string {
  const days = minutes / 1440;
  if (minutes >= 1440 && Number.isInteger(days)) return `${days} ${days === 1 ? 'day' : 'days'}`;
  return minutesText(minutes);
}

/** What a template sets besides its words, in one line. */
export function eventTypeFacts(payload: EventTypePayload) {
  const gaps = payload.bufferBeforeMin + payload.bufferAfterMin;
  return [
    minutesText(eventTypeMinutes(payload)),
    payload.kind === 'interview' ? 'Interview room' : 'Meeting',
    gaps > 0
      ? `${payload.bufferBeforeMin} min free before, ${payload.bufferAfterMin} after`
      : 'No gap between bookings',
    payload.minNoticeMin > 0 ? `${spanText(payload.minNoticeMin)} notice` : 'No notice needed',
    `Up to ${spanText(payload.maxAdvanceDays * 1440)} ahead`,
  ];
}

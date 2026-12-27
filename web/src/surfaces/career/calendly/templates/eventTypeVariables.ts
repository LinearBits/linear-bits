import type { TemplateVariable } from '@linearbits/shared/templates';
import type { EventTypePayload } from './eventTypeTemplates';

const HOUR = 60;
const DAY = 24 * HOUR;

/** Notice and spacing in the units people think in. */
export const NOTICE = {
  hours: (count: number) => count * HOUR,
  days: (count: number) => count * DAY,
} as const;

export const LENGTH_TAG = '{{length}}';

export function lengthVariable(
  minutes: readonly [number, ...number[]],
  start: number = minutes[0],
): TemplateVariable {
  return {
    key: 'length',
    label: 'Length',
    type: 'choice',
    defaultValue: String(start),
    options: minutes.map((value) => ({ value: String(value), label: `${value} minutes` })),
    group: 'Meeting',
  };
}

const PLACES = ['Google Meet', 'Zoom', 'Microsoft Teams', 'Phone call'];

export const PLACE: TemplateVariable = {
  key: 'place',
  label: 'Where you meet',
  placeholder: 'https://meet.google.com/abc-defg-hij',
  options: PLACES.map((value) => ({ value })),
  help: 'An app, a meeting link, a phone number or an address.',
  optional: true,
  remember: true,
  group: 'Meeting',
};

export const ADDRESS: TemplateVariable = {
  ...PLACE,
  key: 'address',
  label: 'Address',
  placeholder: '12 Garden Street, 2nd floor',
  options: undefined,
  help: 'Guests see this on the booking page.',
};

/** The place, or nothing at all: a booking page must never show an unfilled blank. */
export const PLACE_LINE = '{{#if place}}{{place}}{{/if}}';
export const ADDRESS_LINE = '{{#if address}}{{address}}{{/if}}';

type Timing = Pick<
  EventTypePayload,
  | 'durationMinutes'
  | 'bufferBeforeMin'
  | 'bufferAfterMin'
  | 'minNoticeMin'
  | 'maxAdvanceDays'
  | 'length'
>;

/** Length, minutes free before and after, notice in minutes, and how many days ahead. */
export const timing = (
  durationMinutes: number,
  bufferBeforeMin: number,
  bufferAfterMin: number,
  minNoticeMin: number,
  maxAdvanceDays: number,
): Timing => ({
  length: LENGTH_TAG,
  durationMinutes,
  bufferBeforeMin,
  bufferAfterMin,
  minNoticeMin,
  maxAdvanceDays,
});

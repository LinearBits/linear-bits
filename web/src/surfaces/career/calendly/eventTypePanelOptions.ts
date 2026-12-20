import type { CalendlyEventKind, CalendlyEventType } from '@/platform/api/calendlyApi';
import { browserTimezone } from './calendlyUi';

export const DURATION_OPTIONS = [15, 20, 30, 45, 60, 90];
export const NO_EVENT_TYPES: CalendlyEventType[] = [];
export const KIND_OPTIONS: ReadonlyArray<{ value: CalendlyEventKind; label: string }> = [
  { value: 'meeting', label: 'Meeting' },
  { value: 'interview', label: 'Interview' },
];
export const TIMEZONE_SUGGESTIONS = Array.from(
  new Set([
    browserTimezone(),
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ]),
);

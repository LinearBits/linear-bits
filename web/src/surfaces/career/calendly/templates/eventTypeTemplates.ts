import type { TemplateDefinition } from '@linearbits/shared/templates';
import type { TemplateGalleryCategory } from '@linearbits/shared/templates/ui';
import type { CalendlyEventKind, CalendlyEventTypeInput } from '@/platform';
import { eventTypeMinutes } from './eventTypeText';
import { PEOPLE_TEMPLATES } from './eventTypeTemplatesPeople';
import { BUSINESS_TEMPLATES } from './eventTypeTemplatesBusiness';
import { GROUP_TEMPLATES } from './eventTypeTemplatesGroups';

/** Everything an event type starts from, except the time zone, which is the owner's. */
export interface EventTypePayload {
  readonly title: string;
  readonly location: string;
  /** Guests read this on the booking page. */
  readonly description: string;
  readonly kind: CalendlyEventKind;
  readonly durationMinutes: number;
  /** `{{length}}` where the person picks how long; the answer replaces `durationMinutes`. */
  readonly length?: string | undefined;
  readonly bufferBeforeMin: number;
  readonly bufferAfterMin: number;
  readonly minNoticeMin: number;
  readonly maxAdvanceDays: number;
}

/** Where a person's own event type templates are kept. */
export const EVENT_TYPE_LIBRARY = 'event-types';

export type EventTypeTemplate = TemplateDefinition<EventTypePayload>;

export const EVENT_TYPE_CATEGORIES: readonly TemplateGalleryCategory[] = [
  { id: 'interviews', label: 'Interviews' },
  { id: 'coaching', label: 'Coaching' },
  { id: 'office-hours', label: 'Office hours' },
  { id: 'sales', label: 'Sales and demos' },
  { id: 'support', label: 'Support' },
  { id: 'consulting', label: 'Consulting' },
  { id: 'classes', label: 'Classes and groups' },
  { id: 'health', label: 'Health and wellness' },
  { id: 'team', label: 'Team and research' },
];

export const EVENT_TYPE_TEMPLATES: readonly EventTypeTemplate[] = [
  ...PEOPLE_TEMPLATES,
  ...BUSINESS_TEMPLATES,
  ...GROUP_TEMPLATES,
];

/** A blank line stays; the gap left by an unused part does not. */
const tidy = (text: string) =>
  text
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** The form values for a payload whose variables are already filled in. */
export function eventTypeInputFrom(
  payload: EventTypePayload,
  timezone: string,
): CalendlyEventTypeInput {
  return {
    title: tidy(payload.title),
    location: tidy(payload.location),
    description: tidy(payload.description),
    kind: payload.kind,
    durationMinutes: eventTypeMinutes(payload),
    timezone,
    bufferBeforeMin: payload.bufferBeforeMin,
    bufferAfterMin: payload.bufferAfterMin,
    minNoticeMin: payload.minNoticeMin,
    maxAdvanceDays: payload.maxAdvanceDays,
  };
}

/** What a form holds, ready to keep as a template. */
export function eventTypePayloadFrom(input: CalendlyEventTypeInput): EventTypePayload {
  return {
    title: input.title ?? '',
    location: input.location ?? '',
    description: input.description ?? '',
    kind: input.kind ?? 'meeting',
    durationMinutes: input.durationMinutes ?? 30,
    bufferBeforeMin: input.bufferBeforeMin ?? 0,
    bufferAfterMin: input.bufferAfterMin ?? 0,
    minNoticeMin: input.minNoticeMin ?? 240,
    maxAdvanceDays: input.maxAdvanceDays ?? 60,
  };
}

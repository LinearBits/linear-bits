import type { CalendlyEventTypeInput } from '@/platform';
import { useTemplateLibrary } from '@/lib/templates';
import {
  EVENT_TYPE_LIBRARY,
  eventTypePayloadFrom,
  type EventTypePayload,
} from './eventTypeTemplates';
import { EventTypeTemplateEditor } from './EventTypeTemplateEditor';

/** "Save as template" for what the event form holds right now. */
export function SaveEventTypeTemplate({
  input,
  onClose,
}: {
  readonly input: CalendlyEventTypeInput;
  readonly onClose: () => void;
}) {
  const view = useTemplateLibrary<EventTypePayload>('learn', EVENT_TYPE_LIBRARY);
  return (
    <EventTypeTemplateEditor view={view} payload={eventTypePayloadFrom(input)} onClose={onClose} />
  );
}

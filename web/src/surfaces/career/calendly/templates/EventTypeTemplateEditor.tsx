import { useMemo } from 'react';
import { useToast } from '@linearbits/shared/ui/toast';
import {
  TemplateEditorDialog,
  type TemplateTextPart,
  type TextTemplatePayload,
} from '@linearbits/shared/templates/ui';
import type { TemplateValues, TemplateVariable } from '@linearbits/shared/templates';
import type { TemplateLibraryView } from '@/lib/templates';
import {
  EVENT_TYPE_CATEGORIES,
  type EventTypePayload,
  type EventTypeTemplate,
} from './eventTypeTemplates';
import { LENGTH_TAG, PLACE, lengthVariable } from './eventTypeVariables';

const PARTS: readonly TemplateTextPart[] = [
  { key: 'title', label: 'Title', placeholder: 'Demo of {{product}}' },
  {
    key: 'location',
    label: 'Location / meeting link',
    placeholder: 'https://meet.google.com/abc-defg-hij',
    optional: true,
  },
  {
    key: 'description',
    label: 'Description',
    multiline: true,
    placeholder: 'What you will cover, what to bring, and how to move the booking.',
    optional: true,
  },
];

const SUGGESTED: readonly TemplateVariable[] = [
  { key: 'topic', label: 'Topic', placeholder: 'Pricing for online shops' },
  PLACE,
  lengthVariable([15, 30, 45, 60], 30),
];

/** Keep an event type as a template, or change one of your own. The numbers ride along unchanged. */
export function EventTypeTemplateEditor({
  view,
  payload,
  template,
  onClose,
}: {
  readonly view: TemplateLibraryView<EventTypePayload>;
  readonly payload: EventTypePayload;
  /** The saved template being changed; leave out to save a new one. */
  readonly template?: EventTypeTemplate | undefined;
  readonly onClose: () => void;
}) {
  const { push } = useToast();
  const text = useMemo<TextTemplatePayload>(
    () => ({
      title: payload.title,
      location: payload.location,
      description: payload.description,
    }),
    [payload],
  );
  const known = useMemo<TemplateValues | undefined>(
    () => (template ? undefined : { place: payload.location }),
    [payload.location, template],
  );
  return (
    <TemplateEditorDialog
      open
      onClose={onClose}
      parts={PARTS}
      categories={EVENT_TYPE_CATEGORIES}
      suggestedVariables={SUGGESTED}
      known={known}
      initial={
        template
          ? { ...template, payload: text }
          : { title: payload.title, category: 'team', payload: text }
      }
      onSave={({ payload: written, ...result }) => {
        const own = view.saved.find((item) => item.id === template?.id);
        // The dialog sees the words only, so a length to choose has to be carried over.
        const isLength = (variable: TemplateVariable) => variable.key === 'length';
        const length = [...result.variables, ...(template?.variables ?? [])].find(isLength);
        const saved = view.library.save<EventTypePayload>({
          ...(own ? { id: own.id, basedOn: own.basedOn, tags: own.tags, when: own.when } : {}),
          ...result,
          variables:
            length && !result.variables.some(isLength)
              ? [...result.variables, length]
              : result.variables,
          payload: {
            ...payload,
            length: length ? LENGTH_TAG : undefined,
            title: written['title'] ?? '',
            location: written['location'] ?? '',
            description: written['description'] ?? '',
          },
        });
        push(`Saved “${saved.title}” to your templates`, 'good');
      }}
    />
  );
}

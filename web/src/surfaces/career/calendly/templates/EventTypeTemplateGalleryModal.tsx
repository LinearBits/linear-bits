import { useId, useState } from 'react';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { templateVariables, type TemplateDefinition } from '@linearbits/shared/templates';
import {
  TemplateGallery,
  useLeaveTemplate,
  useTemplateAnswers,
} from '@linearbits/shared/templates/ui';
import type { CalendlyEventTypeInput } from '@/platform';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { EventTypeTemplateEditor } from './EventTypeTemplateEditor';
import { EventTypeTemplateFill } from './EventTypeTemplateFill';
import { minutesText } from './eventTypeText';
import {
  EVENT_TYPE_CATEGORIES,
  EVENT_TYPE_LIBRARY,
  EVENT_TYPE_TEMPLATES,
  eventTypeInputFrom,
  type EventTypePayload,
  type EventTypeTemplate,
} from './eventTypeTemplates';

const NO_PLACES: readonly string[] = [];

export interface EventTypeTemplateGalleryModalProps {
  readonly open: boolean;
  readonly timezone: string;
  readonly places?: readonly string[] | undefined;
  readonly onClose: () => void;
  /**
   * The finished form values; nothing is created until the person saves the form.
   * `answered` when they typed or chose any of it.
   */
  readonly onUse: (
    input: CalendlyEventTypeInput,
    template: EventTypeTemplate,
    answered: boolean,
  ) => void;
  readonly onStartBlank: () => void;
}

export function EventTypeTemplateGalleryModal(props: EventTypeTemplateGalleryModalProps) {
  return props.open ? <GalleryBody {...props} /> : null;
}

function GalleryBody({
  timezone,
  places = NO_PLACES,
  onClose,
  onUse,
  onStartBlank,
}: EventTypeTemplateGalleryModalProps) {
  const titleId = useId();
  const view = useTemplateLibrary<EventTypePayload>(
    'learn',
    EVENT_TYPE_LIBRARY,
    EVENT_TYPE_TEMPLATES,
  );
  const gallery = useTemplateGalleryActions(view);
  const [filling, setFilling] = useState<EventTypeTemplate | null>(null);
  const [editing, setEditing] = useState<EventTypeTemplate | null>(null);
  const answers = useTemplateAnswers();
  const { leave, question } = useLeaveTemplate(answers.answered, onClose);

  const finish = (
    input: CalendlyEventTypeInput,
    template: EventTypeTemplate,
    answers?: Readonly<Record<string, string>>,
    answered = false,
  ) => {
    view.library.markUsed(template.id, answers);
    onUse(input, template, answered);
  };
  const pick = (template: TemplateDefinition<EventTypePayload>) => {
    if (templateVariables(template).length > 0) setFilling(template);
    else finish(eventTypeInputFrom(template.payload, timezone), template);
  };

  return (
    <>
      <SectionedDialog open onClose={leave} size="xlarge" labelledBy={titleId}>
        <DialogHeader
          id={titleId}
          title={filling ? filling.title : 'Event type templates'}
          description={
            filling
              ? 'Fill in your details. You can still change everything in the form.'
              : 'Each one sets the length, the time between bookings, the notice you need, and what guests read.'
          }
          onClose={leave}
        />
        {filling ? (
          <EventTypeTemplateFill
            key={filling.id}
            template={filling}
            answers={answers}
            question={question}
            places={places}
            remembered={view.answers}
            timezone={timezone}
            onBack={() => setFilling(null)}
            onUse={(input, answers, answered) => finish(input, filling, answers, answered)}
          />
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <TemplateGallery
                {...gallery}
                categories={EVENT_TYPE_CATEGORIES}
                searchLabel="Search event type templates"
                searchPlaceholder="Search, such as demo or lesson"
                onPick={pick}
                onEdit={setEditing}
                renderMeta={({ payload }) =>
                  payload.kind === 'interview'
                    ? `${minutesText(payload.durationMinutes)} · Interview room`
                    : minutesText(payload.durationMinutes)
                }
              />
            </div>
            <DialogFooter>
              {question ?? <Btn onClick={onStartBlank}>Start from scratch</Btn>}
            </DialogFooter>
          </>
        )}
      </SectionedDialog>
      {editing ? (
        <EventTypeTemplateEditor
          view={view}
          template={editing}
          payload={editing.payload}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter } from '@linearbits/design/ui/SectionedDialog';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import type { TemplateValues } from '@linearbits/shared/templates';
import {
  TemplateFields,
  TemplateText,
  templateFieldId,
  useTemplateDraft,
  type TemplateAnswers,
} from '@linearbits/shared/templates/ui';
import type { CalendlyEventTypeInput } from '@/platform';
import { openBlanks } from '../openBlanks';
import { eventTypeInputFrom, type EventTypeTemplate } from './eventTypeTemplates';
import { eventTypeFacts, placeOrNothing } from './eventTypeText';

/** Fill in what changes, and see the booking page as guests will read it. */
export function EventTypeTemplateFill({
  template,
  answers,
  question,
  places,
  remembered,
  timezone,
  onBack,
  onUse,
}: {
  readonly template: EventTypeTemplate;
  readonly answers: TemplateAnswers;
  /** Takes the place of the buttons while closing asks. */
  readonly question: ReactNode;
  /** Places the person's other event types already use, offered first. */
  readonly places: readonly string[];
  readonly remembered: TemplateValues;
  readonly timezone: string;
  readonly onBack: () => void;
  readonly onUse: (
    input: CalendlyEventTypeInput,
    answers: Readonly<Record<string, string>>,
    answered: boolean,
  ) => void;
}) {
  const prefix = useId();
  const [tried, setTried] = useState(false);
  const own = useMemo<EventTypeTemplate>(
    () => ({
      ...template,
      payload: { ...template.payload, location: placeOrNothing(template.payload.location) },
      variables: template.variables?.map((variable) =>
        variable.key === 'place' && places.length > 0
          ? {
              ...variable,
              options: [
                ...places.map((value) => ({ value })),
                ...(variable.options ?? []).filter((option) => !places.includes(option.value)),
              ],
            }
          : variable,
      ),
    }),
    [places, template],
  );
  const draft = useTemplateDraft(own, { remembered, answers });
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(prefix, key))?.focus();
  const first = useRef(draft.unfinished[0]?.key ?? draft.variables[0]?.key);

  // The card that was clicked is gone; without this, focus falls back to the page.
  useEffect(() => {
    if (first.current) document.getElementById(templateFieldId(prefix, first.current))?.focus();
  }, [prefix]);

  const filled = draft.render();
  const gap = draft.unfinished[0];
  // An optional answer nobody gave can still be printed, and guests would read the blank.
  const blank = gap
    ? undefined
    : openBlanks([filled.title, filled.location, filled.description])[0];

  const use = () => {
    if (gap || blank) {
      setTried(true);
      const field = gap ?? draft.variables.find(({ label }) => label === blank);
      if (field) focusField(field.key);
      return;
    }
    const lasting = Object.fromEntries(
      draft.variables.flatMap(({ key, remember }) =>
        remember ? [[key, draft.values[key] ?? '']] : [],
      ),
    );
    const answered = Object.values(draft.resolved).some(({ origin }) => origin === 'typed');
    onUse(eventTypeInputFrom(filled, timezone), lasting, answered);
  };

  const { title, location, description } = own.payload;
  const place = draft.segments(location);
  const facts = eventTypeFacts(filled);

  return (
    <>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 md:grid-cols-2">
        {tried && blank ? (
          <p role="alert" className="m-0 text-[12px] text-bad md:col-span-2">
            Add “{blank}” first. This event type mentions it.
          </p>
        ) : null}
        <TemplateFields
          variables={draft.variables}
          resolved={draft.resolved}
          onChange={draft.setValue}
          onReset={draft.resetValue}
          idPrefix={prefix}
          problems={tried ? draft.problems : undefined}
        />
        <section
          aria-label="Preview"
          className={cn(
            RADIUS_SHELL,
            'flex min-w-0 flex-col gap-2 self-start border border-edge bg-panel2 p-3',
          )}
        >
          <TemplateText
            segments={draft.segments(title)}
            onPickGap={focusField}
            className="text-[14px] font-semibold"
          />
          <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[12px] text-ink3">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          {place.length > 0 ? <TemplateText segments={place} onPickGap={focusField} /> : null}
          <TemplateText segments={draft.segments(description)} onPickGap={focusField} />
        </section>
      </div>
      <DialogFooter>
        {question ?? (
          <>
            <Btn
              variant="quiet"
              onClick={onBack}
              icon={<ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />}
            >
              All templates
            </Btn>
            <Btn variant="primary" onClick={use}>
              Use template
            </Btn>
          </>
        )}
      </DialogFooter>
    </>
  );
}

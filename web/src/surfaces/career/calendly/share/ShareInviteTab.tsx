import { useId, useMemo, useState } from 'react';
import {
  BookmarkPlusIcon,
  CheckIcon,
  CopyIcon,
  LayoutTemplateIcon,
  MailIcon,
  PencilIcon,
} from 'lucide-react';
import { Btn, Field, TextArea, TextInput } from '@linearbits/design/ui/formControls';
import { cn } from '@linearbits/design/ui/cn';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { useToast } from '@linearbits/shared/ui/toast';
import type { TemplateValues } from '@linearbits/shared/templates';
import {
  TemplateEditorDialog,
  TemplateFields,
  TemplateGallery,
  TemplateText,
  templateFieldId,
  useTemplateDraft,
  type TemplateTextPart,
  type TextTemplatePayload,
} from '@linearbits/shared/templates/ui';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  useTemplateGalleryActions,
  useTemplateLibrary,
  type TemplateLibraryView,
} from '@/lib/templates';
import { useAuthOptional } from '@/platform/session/authContext';
import type { CalendlyEventType } from '@/platform';
import { CALENDLY_COPY_FEEDBACK_MS } from '../calendlyUi';
import {
  INVITE_CATEGORIES,
  INVITE_FACTS,
  INVITE_LIBRARY,
  INVITE_TEMPLATES,
  INVITE_VARIABLES,
  firstInvite,
  type InvitePayload,
  type InviteTemplate,
} from './inviteTemplates';

const FACT_KEYS = new Set(INVITE_FACTS.map((variable) => variable.key));
const GAP = /\[\[[^[\]\n]+\]\]/;
const PARTS: readonly TemplateTextPart[] = [
  { key: 'subject', label: 'Subject', placeholder: 'Pick a time: {{event}}', optional: true },
  {
    key: 'body',
    label: 'Message',
    multiline: true,
    placeholder: 'Hi {{guest | first}}, please pick a time: {{link}}',
  },
];

type Editing = {
  readonly template?: InviteTemplate | undefined;
  /** What "Save as template" starts from. */
  readonly start?: Pick<InviteTemplate, 'payload' | 'variables'> | undefined;
};

/** Pick a message, fill in what changes, then copy it or open it in the mail app. */
export function ShareInviteTab({
  eventType,
  bookingUrl,
  guestName,
  guestEmail,
}: {
  readonly eventType: CalendlyEventType;
  readonly bookingUrl: string;
  readonly guestName: string;
  readonly guestEmail: string;
}) {
  const view = useTemplateLibrary<InvitePayload>('learn', INVITE_LIBRARY, INVITE_TEMPLATES);
  const gallery = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<InviteTemplate>(() =>
    firstInvite(view.templates, view.recent, eventType.kind),
  );
  // An edited template shows its new words; a deleted one stays usable until another is picked.
  const template = view.templates.find((item) => item.id === picked.id) ?? picked;
  const [browsing, setBrowsing] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  /** The person's own wording; null while the message still follows its template. */
  const [edited, setEdited] = useState<InvitePayload | null>(null);
  const { push } = useToast();
  const ownName = useAuthOptional()?.profile?.display_name ?? '';
  const context = useMemo<TemplateValues>(
    () => ({
      link: bookingUrl,
      event: eventType.title,
      length: String(eventType.durationMinutes),
      role: eventType.jobTitle,
      guest: guestName,
      your_name: ownName,
    }),
    [bookingUrl, eventType, guestName, ownName],
  );

  const dropWording = (message: string) => {
    if (!edited) return;
    setEdited(null);
    push(message, 'info', {
      label: 'Undo',
      onClick: () => {
        setPicked(template);
        setEdited(edited);
        setBrowsing(false);
      },
    });
  };

  return (
    <>
      {browsing ? (
        <div className="flex flex-col gap-3">
          <TemplateGallery
            {...gallery}
            categories={INVITE_CATEGORIES}
            activeId={template.id}
            searchLabel="Search messages"
            searchPlaceholder="Search, such as reminder"
            gridClassName="@3xl:grid-cols-2"
            onPick={(next) => {
              dropWording(`Replaced your wording with “${next.title}”`);
              setPicked(next);
              setBrowsing(false);
            }}
            onCreate={() => setEditing({})}
            createLabel="New message"
            onEdit={(next) => setEditing({ template: next })}
          />
          <div>
            <Btn onClick={() => setBrowsing(false)}>Back to the message</Btn>
          </div>
        </div>
      ) : null}
      {/* Kept while browsing, so the answers already typed carry over to the next message. */}
      <div hidden={browsing}>
        <InviteComposer
          template={template}
          context={context}
          remembered={view.answers}
          guestEmail={guestEmail}
          edited={edited}
          onEdit={setEdited}
          onDropWording={() => dropWording('Back to the template’s wording')}
          onBrowse={() => setBrowsing(true)}
          onSaveAs={() =>
            setEditing({
              start: edited
                ? { payload: edited }
                : { payload: template.payload, variables: template.variables },
            })
          }
          onUsed={(answers) => view.library.markUsed(template.id, answers)}
        />
      </div>
      {editing ? (
        <InviteEditor
          view={view}
          editing={editing}
          context={context}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

function InviteEditor({
  view,
  editing: { template, start },
  context,
  onClose,
}: {
  readonly view: TemplateLibraryView<InvitePayload>;
  readonly editing: Editing;
  readonly context: TemplateValues;
  readonly onClose: () => void;
}) {
  const { push } = useToast();
  return (
    <TemplateEditorDialog
      open
      onClose={onClose}
      parts={PARTS}
      categories={INVITE_CATEGORIES}
      suggestedVariables={INVITE_VARIABLES}
      known={start ? context : undefined}
      heading={template ? 'Edit message' : start ? 'Save as template' : 'New message'}
      initial={template ?? start}
      onSave={({ payload, ...result }) => {
        const own = view.saved.find((item) => item.id === template?.id);
        const saved = view.library.save<InvitePayload>({
          ...(own ? { id: own.id, basedOn: own.basedOn, tags: own.tags, when: own.when } : {}),
          ...result,
          payload: invitePayload(payload),
        });
        push(`Saved “${saved.title}” to your templates`, 'good');
      }}
    />
  );
}

const invitePayload = (payload: TextTemplatePayload): InvitePayload => ({
  subject: payload['subject'] ?? '',
  body: payload['body'] ?? '',
});

function InviteComposer({
  template,
  context,
  remembered,
  guestEmail,
  edited,
  onEdit,
  onDropWording,
  onBrowse,
  onSaveAs,
  onUsed,
}: {
  readonly template: InviteTemplate;
  readonly context: TemplateValues;
  readonly remembered: TemplateValues;
  readonly guestEmail: string;
  readonly onBrowse: () => void;
  readonly edited: InvitePayload | null;
  readonly onEdit: (message: InvitePayload) => void;
  readonly onDropWording: () => void;
  readonly onSaveAs: () => void;
  readonly onUsed: (answers: Readonly<Record<string, string>>) => void;
}) {
  const prefix = useId();
  const draft = useTemplateDraft(template, { context, remembered });
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { copiedKey, copy } = useKeyedCopyFeedback<'body' | 'subject'>(CALENDLY_COPY_FEEDBACK_MS);
  const fields = draft.variables.filter((variable) => !FACT_KEYS.has(variable.key));
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(prefix, key))?.focus();

  /** The message, or null with the reason on screen: a blank must never reach a guest. */
  const finished = (): InvitePayload | null => {
    if (edited) {
      if (!GAP.test(edited.subject) && !GAP.test(edited.body)) return edited;
      setProblem('Fill in the parts in [[double brackets]] first.');
      return null;
    }
    // The link and the event's facts are the app's own; a local link has no dot and is still right.
    const gap = draft.unfinished.find((variable) => !FACT_KEYS.has(variable.key));
    if (gap) {
      setTried(true);
      focusField(gap.key);
      return null;
    }
    return draft.render();
  };
  const send = (run: (message: InvitePayload) => void) => {
    const message = finished();
    if (!message) return;
    setProblem(null);
    onUsed(
      Object.fromEntries(
        draft.variables.flatMap(({ key, remember }) =>
          remember ? [[key, draft.values[key] ?? '']] : [],
        ),
      ),
    );
    run(message);
  };
  const subject = edited?.subject ?? template.payload.subject;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold text-ink">{template.title}</h3>
        <Btn
          onClick={onBrowse}
          icon={<LayoutTemplateIcon aria-hidden="true" className="size-3.5" />}
        >
          Choose another message
        </Btn>
      </div>

      {edited ? (
        <div className="flex flex-col gap-3">
          <Field label="Subject">
            <TextInput
              value={edited.subject}
              placeholder="Pick a time that suits you"
              onChange={(event) => onEdit({ ...edited, subject: event.target.value })}
            />
          </Field>
          <Field label="Message">
            <TextArea
              rows={10}
              value={edited.body}
              placeholder="Write your message, and keep the booking link in it."
              onChange={(event) => {
                onEdit({ ...edited, body: event.target.value });
                setProblem(null);
              }}
            />
          </Field>
        </div>
      ) : (
        <>
          <TemplateFields
            variables={fields}
            resolved={draft.resolved}
            onChange={draft.setValue}
            onReset={draft.resetValue}
            idPrefix={prefix}
            contextLabel="Filled in for you"
            problems={tried ? draft.problems : undefined}
          />
          <section
            aria-label="Message preview"
            className={cn(
              RADIUS_SHELL,
              'flex min-w-0 flex-col gap-2 border border-edge bg-panel2 p-3',
            )}
          >
            {template.payload.subject ? (
              <TemplateText
                segments={draft.segments(template.payload.subject)}
                onPickGap={focusField}
                className="font-semibold"
              />
            ) : null}
            <TemplateText segments={draft.segments(template.payload.body)} onPickGap={focusField} />
          </section>
        </>
      )}

      {problem ? (
        <p role="alert" className="m-0 text-[12px] text-bad">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          icon={
            copiedKey === 'body' ? (
              <CheckIcon aria-hidden="true" className="size-3.5" />
            ) : (
              <CopyIcon aria-hidden="true" className="size-3.5" />
            )
          }
          onClick={() => send((message) => void copy('body', message.body))}
        >
          {copiedKey === 'body' ? 'Copied message' : 'Copy message'}
        </Btn>
        {subject ? (
          <>
            <Btn onClick={() => send((message) => void copy('subject', message.subject))}>
              {copiedKey === 'subject' ? 'Copied subject' : 'Copy subject'}
            </Btn>
            <Btn
              icon={<MailIcon aria-hidden="true" className="size-3.5" />}
              onClick={() =>
                send((message) => {
                  const query = `subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`;
                  window.location.href = `mailto:${encodeURIComponent(guestEmail.trim())}?${query}`;
                })
              }
            >
              Open in mail app
            </Btn>
          </>
        ) : null}
        <span className="ms-auto flex flex-wrap items-center gap-1">
          {edited ? (
            <Btn variant="quiet" onClick={onDropWording}>
              Back to the template
            </Btn>
          ) : (
            <Btn
              variant="quiet"
              icon={<PencilIcon aria-hidden="true" className="size-3.5" />}
              onClick={() => onEdit(draft.render())}
            >
              Edit wording
            </Btn>
          )}
          <Btn
            variant="quiet"
            icon={<BookmarkPlusIcon aria-hidden="true" className="size-3.5" />}
            onClick={onSaveAs}
          >
            Save as template
          </Btn>
        </span>
      </div>
    </div>
  );
}

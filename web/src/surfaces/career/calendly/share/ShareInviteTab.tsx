import { useEffect, useId, useMemo, useState } from 'react';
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
import { openBlanks } from '../openBlanks';
import {
  inviteAsTemplate,
  inviteToKeep,
  readsWithoutGuest,
  relinked,
  type GuestDetails,
} from './guestDetails';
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

/** The person's own wording, with the link and the guest it was written around. */
interface EditedInvite {
  readonly message: InvitePayload;
  readonly link: string;
  readonly guest: string;
  readonly email: string;
}

/** Wording that outlives the dialog, by event type. */
export type KeptInvites = Map<
  string,
  { readonly template: InviteTemplate; readonly edited: EditedInvite }
>;

/** Pick a message, fill in what changes, then copy it or open it in the mail app. */
export function ShareInviteTab({
  eventType,
  bookingUrl,
  guestName,
  guestEmail,
  kept,
}: {
  readonly eventType: CalendlyEventType;
  readonly bookingUrl: string;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly kept?: KeptInvites | undefined;
}) {
  const view = useTemplateLibrary<InvitePayload>('learn', INVITE_LIBRARY, INVITE_TEMPLATES);
  const gallery = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<InviteTemplate>(
    () =>
      kept?.get(eventType.id)?.template ?? firstInvite(view.templates, view.recent, eventType.kind),
  );
  // An edited template shows its new words; a deleted one stays usable until another is picked.
  const template = view.templates.find((item) => item.id === picked.id) ?? picked;
  const [browsing, setBrowsing] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  /** Null while the message still follows its template. */
  const [edited, setEdited] = useState<EditedInvite | null>(
    () => kept?.get(eventType.id)?.edited ?? null,
  );
  // The link carries the guest's details: one written for the last guest must not reach the next.
  if (edited && edited.link !== bookingUrl) {
    setEdited({ ...edited, link: bookingUrl, message: relinked(edited.message, bookingUrl) });
  }
  useEffect(() => {
    if (edited) kept?.set(eventType.id, { template, edited });
    else kept?.delete(eventType.id);
  }, [edited, eventType.id, kept, template]);
  const shown = useMemo(
    () => ({ ...template, payload: readsWithoutGuest(template.payload) }),
    [template],
  );
  const { push } = useToast();
  const ownName = useAuthOptional()?.profile?.display_name ?? '';
  const context = useMemo<TemplateValues>(
    () => ({
      link: bookingUrl,
      event: eventType.title,
      length: String(eventType.durationMinutes),
      role: eventType.jobTitle,
      guest: guestName,
      guest_email: guestEmail,
      your_name: ownName,
    }),
    [bookingUrl, eventType, guestEmail, guestName, ownName],
  );
  const guest: GuestDetails = {
    link: bookingUrl,
    names: [guestName, edited?.guest ?? ''],
    emails: [guestEmail, edited?.email ?? ''],
  };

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
          template={shown}
          context={context}
          remembered={view.answers}
          guestEmail={guestEmail}
          edited={edited?.message ?? null}
          onEdit={(message, name) =>
            setEdited({
              message,
              link: bookingUrl,
              guest: name ?? edited?.guest ?? '',
              email: guestEmail || (edited?.email ?? ''),
            })
          }
          onDropWording={() => dropWording('Back to the template’s wording')}
          onBrowse={() => setBrowsing(true)}
          onSaveAs={() =>
            setEditing({
              start: edited
                ? {
                    payload: inviteAsTemplate(edited.message, guest),
                    variables: INVITE_VARIABLES,
                  }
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
          guest={guest}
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
  guest,
  onClose,
}: {
  readonly view: TemplateLibraryView<InvitePayload>;
  readonly editing: Editing;
  readonly context: TemplateValues;
  readonly guest: GuestDetails;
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
      onSave={({ payload, variables, ...result }) => {
        const own = view.saved.find((item) => item.id === template?.id);
        const saved = view.library.save<InvitePayload>({
          ...(own ? { id: own.id, basedOn: own.basedOn, tags: own.tags, when: own.when } : {}),
          ...result,
          ...inviteToKeep(invitePayload(payload), variables, guest),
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
  /** `guest` comes with the first wording: the name the template was filled in with. */
  readonly onEdit: (message: InvitePayload, guest?: string) => void;
  readonly onDropWording: () => void;
  readonly onSaveAs: () => void;
  readonly onUsed: (answers: Readonly<Record<string, string>>) => void;
}) {
  const prefix = useId();
  const draft = useTemplateDraft(template, { context, remembered });
  const [tried, setTried] = useState(false);
  const { copiedKey, copy } = useKeyedCopyFeedback<'body' | 'subject'>(CALENDLY_COPY_FEEDBACK_MS);
  const fields = draft.variables.filter((variable) => !FACT_KEYS.has(variable.key));
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(prefix, key))?.focus();

  const written = edited ?? draft.render();
  // The link and the event's facts are the app's own; a local link has no dot and is still right.
  const gap = edited ? undefined : draft.unfinished.find(({ key }) => !FACT_KEYS.has(key));
  // An optional answer nobody gave can still be printed: a blank must never reach a guest.
  const blank = gap ? undefined : openBlanks([written.subject, written.body])[0];
  const send = (run: (message: InvitePayload) => void) => {
    if (gap || blank) {
      setTried(true);
      const field = gap ?? fields.find(({ label }) => label === blank);
      if (field) focusField(field.key);
      return;
    }
    setTried(false);
    onUsed(
      Object.fromEntries(
        draft.variables.flatMap(({ key, remember }) =>
          remember ? [[key, draft.values[key] ?? '']] : [],
        ),
      ),
    );
    run(written);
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
              onChange={(event) => onEdit({ ...edited, body: event.target.value })}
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

      {tried && blank ? (
        <p role="alert" className="m-0 text-[12px] text-bad">
          {edited
            ? `Replace [[${blank}]] in the message first.`
            : `Add “${blank}”, or edit the wording to leave it out.`}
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
              onClick={() => {
                setTried(false);
                onEdit(written, draft.values['guest']);
              }}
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

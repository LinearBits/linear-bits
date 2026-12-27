import { useId, useMemo, useState } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import {
  TemplateEditorDialog,
  TemplateFields,
  TemplateGallery,
  TemplateText,
  templateFieldId,
  useTemplateDraft,
  type TemplateTextPart,
} from '@linearbits/shared/templates/ui';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useToast } from '@linearbits/shared/ui/toast';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { PROGRAMMING_LANGUAGE_LABELS } from '@/lib/programmingLanguage';
import {
  useTemplateGalleryActions,
  useTemplateLibrary,
  type TemplateLibraryView,
} from '@/lib/templates';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { COACH_PROMPT_CATEGORIES, COACH_PROMPTS } from './coachPrompts';
import { COACH_PROMPT_SURFACE, type CoachPrompt } from './coachPromptModel';
import { CODE, DIFFICULTY, GOAL, LANGUAGE, PROBLEM, TOPIC } from './coachPromptVariables';

type PromptPayload = CoachPrompt['payload'];

/** The coach refuses a longer message, and counts bytes: an accented letter is two. */
const MESSAGE_LIMIT = 8000;
const byteLength = (text: string) => new TextEncoder().encode(text).length;

const PARTS: readonly TemplateTextPart[] = [
  {
    key: 'prompt',
    label: 'Prompt',
    multiline: true,
    placeholder: 'Explain {{topic}} with one example in {{language}}, then ask me a question.',
  },
];

const SUGGESTED = [TOPIC, PROBLEM, LANGUAGE, DIFFICULTY, GOAL, CODE];

function PromptEditor({
  view,
  initial,
  heading,
  onClose,
}: {
  readonly view: TemplateLibraryView<PromptPayload>;
  readonly initial?: Partial<TemplateDefinition<PromptPayload>> | undefined;
  readonly heading: string;
  readonly onClose: () => void;
}) {
  const { push } = useToast();
  return (
    <TemplateEditorDialog
      open
      parts={PARTS}
      initial={initial}
      heading={heading}
      categories={COACH_PROMPT_CATEGORIES}
      suggestedVariables={SUGGESTED}
      onClose={onClose}
      onSave={(result) => {
        const own = view.saved.find((item) => item.id === initial?.id);
        const saved = view.library.save<PromptPayload>({
          ...(own ? { id: own.id, basedOn: own.basedOn, tags: own.tags, when: own.when } : {}),
          ...result,
        });
        push(`Saved “${saved.title}” to your prompts`, 'good');
      }}
    />
  );
}

function FillPrompt({
  prompt,
  answers,
  subject,
  typed,
  titleId,
  onBack,
  onClose,
  onUse,
}: {
  readonly prompt: CoachPrompt;
  readonly answers: Readonly<Record<string, string>>;
  readonly subject: string | undefined;
  readonly typed: string;
  readonly titleId: string;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onUse: (text: string, values: Readonly<Record<string, string>>) => void;
}) {
  const fieldPrefix = useId();
  const [language] = useProgrammingLanguage();
  const template = useMemo(
    () => ({
      ...prompt,
      variables: prompt.variables?.map((variable) =>
        variable.key === LANGUAGE.key
          ? { ...variable, defaultValue: PROGRAMMING_LANGUAGE_LABELS[language] }
          : variable,
      ),
    }),
    [language, prompt],
  );
  const context = useMemo(() => (subject ? { lesson: subject } : {}), [subject]);
  const draft = useTemplateDraft(template, { context, remembered: answers });
  const [checked, setChecked] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(fieldPrefix, key))?.focus();
  const use = () => {
    const first = draft.unfinished[0];
    if (first) {
      setChecked(true);
      focusField(first.key);
      return;
    }
    const text = draft.render().prompt?.trim() ?? '';
    if (byteLength(typed) + byteLength(text) + 2 > MESSAGE_LIMIT) {
      setTooLong(true);
      return;
    }
    onUse(text, draft.values);
  };
  return (
    <>
      <DialogHeader
        id={titleId}
        title={prompt.title}
        description={prompt.when ?? prompt.description}
        onClose={onClose}
      />
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 md:grid-cols-2">
        {draft.variables.length > 0 ? (
          <TemplateFields
            idPrefix={fieldPrefix}
            variables={draft.variables}
            resolved={draft.resolved}
            onChange={(key, value) => {
              setTooLong(false);
              draft.setValue(key, value);
            }}
            onReset={draft.resetValue}
            contextLabel="From what you have open"
            {...(checked ? { problems: draft.problems } : {})}
          />
        ) : (
          <p className="m-0 text-[13px] text-ink2">Nothing to fill in. This prompt is ready.</p>
        )}
        <section
          aria-label="Your message"
          className="min-w-0 rounded-[var(--radius)] border border-edge bg-panel2/50 p-3"
        >
          <TemplateText
            segments={draft.segments(prompt.payload.prompt ?? '')}
            onPickGap={focusField}
            className="text-[13px] leading-relaxed"
          />
        </section>
      </div>
      <DialogFooter>
        <p
          className={`m-0 me-auto text-[12px] ${tooLong ? 'text-bad' : 'text-ink2'}`}
          role={tooLong ? 'alert' : undefined}
        >
          {tooLong
            ? 'The coach reads up to 8,000 characters in one message. Paste a shorter part.'
            : typed
              ? 'This goes below what you have typed. Nothing is sent yet.'
              : 'You can change it before you send it. Nothing is sent yet.'}
        </p>
        <Btn variant="quiet" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          Back
        </Btn>
        <Btn variant="primary" onClick={use}>
          Put in message
        </Btn>
      </DialogFooter>
    </>
  );
}

interface CoachPromptDialogProps {
  readonly mode: 'pick' | 'save';
  /** What is typed in the message box now. */
  readonly draft: string;
  /** The lesson or problem the coach was opened from. */
  readonly subject?: string | undefined;
  readonly onInsert: (text: string) => void;
  readonly onClose: () => void;
}

/** Pick a prompt, fill in the topic, and put it in the message box. It never sends. */
export function CoachPromptDialog({
  mode,
  draft,
  subject,
  onInsert,
  onClose,
}: CoachPromptDialogProps) {
  const titleId = useId();
  const view = useTemplateLibrary('learn', COACH_PROMPT_SURFACE, COACH_PROMPTS);
  const actions = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<CoachPrompt | null>(null);
  const [editing, setEditing] = useState<CoachPrompt | 'new' | null>(null);

  if (mode === 'save') {
    return (
      <PromptEditor
        view={view}
        initial={{ payload: { prompt: draft.trim() } }}
        heading="Save as prompt"
        onClose={onClose}
      />
    );
  }

  const use = (prompt: CoachPrompt, text: string, values: Readonly<Record<string, string>>) => {
    const stable = (prompt.variables ?? []).filter((variable) => variable.remember);
    view.library.markUsed(
      prompt.id,
      Object.fromEntries(stable.map((variable) => [variable.key, values[variable.key]])),
    );
    onInsert(text);
    onClose();
  };

  return (
    <>
      <SectionedDialog open onClose={onClose} size="xlarge" labelledBy={titleId}>
        {picked ? (
          <FillPrompt
            key={picked.id}
            prompt={picked}
            answers={view.answers}
            subject={subject}
            typed={draft.trim()}
            titleId={titleId}
            onBack={() => setPicked(null)}
            onClose={onClose}
            onUse={(text, values) => use(picked, text, values)}
          />
        ) : (
          <>
            <DialogHeader
              id={titleId}
              title="Start from a prompt"
              description="Pick one and fill in the gaps. It goes in your message box for you to send."
              onClose={onClose}
            />
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <TemplateGallery<CoachPrompt>
                {...actions}
                categories={COACH_PROMPT_CATEGORIES}
                onPick={setPicked}
                onEdit={setEditing}
                onCreate={() => setEditing('new')}
                createLabel="Write your own"
                searchLabel="Search prompts"
                searchPlaceholder="Search by what you need, such as hint or resume"
              />
            </div>
          </>
        )}
      </SectionedDialog>
      {editing ? (
        <PromptEditor
          view={view}
          initial={editing === 'new' ? undefined : editing}
          heading={editing === 'new' ? 'New prompt' : 'Edit prompt'}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

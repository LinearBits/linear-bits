import { useMemo, useState } from 'react';
import {
  TemplateEditorDialog,
  TemplateGallery,
  TemplateText,
  type TemplateDraft,
  type TemplateTextPart,
} from '@linearbits/shared/templates/ui';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useToast } from '@linearbits/shared/ui/toast';
import { TemplateSteps } from '@/components/shared/TemplateSteps';
import { PROGRAMMING_LANGUAGE_LABELS } from '@/lib/programmingLanguage';
import {
  useTemplateGalleryActions,
  useTemplateLibrary,
  type TemplateLibraryView,
} from '@/lib/templates';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { COACH_PROMPT_CATEGORIES, COACH_PROMPTS } from './coachPrompts';
import { COACH_PROMPT_SURFACE, promptBlanks, type CoachPrompt } from './coachPromptModel';
import { CODE, DIFFICULTY, GOAL, LANGUAGE, PROBLEM, TOPIC } from './coachPromptVariables';

type PromptPayload = CoachPrompt['payload'];
type PromptDraft = TemplateDraft<PromptPayload | null>;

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

interface CoachPromptDialogProps {
  readonly mode: 'pick' | 'save';
  /** What is typed in the message box now. */
  readonly draft: string;
  /** The lesson or problem the coach was opened from. */
  readonly subject?: string | undefined;
  /** `blanks` are the gaps left in the text, brackets included. */
  readonly onInsert: (text: string, blanks: readonly string[]) => void;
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
  const [language] = useProgrammingLanguage();
  const view = useTemplateLibrary('learn', COACH_PROMPT_SURFACE, COACH_PROMPTS);
  const actions = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<CoachPrompt | null>(null);
  const [editing, setEditing] = useState<CoachPrompt | 'new' | null>(null);
  const fillable = useMemo(
    () =>
      picked && {
        ...picked,
        // The language chosen in the app, not the one of the last prompt: that one goes stale.
        variables: picked.variables?.map((variable) =>
          variable.key === LANGUAGE.key
            ? {
                ...variable,
                defaultValue: PROGRAMMING_LANGUAGE_LABELS[language],
                remember: false,
              }
            : variable,
        ),
      },
    [language, picked],
  );
  const context = useMemo(() => (subject ? { lesson: subject } : {}), [subject]);
  const typed = draft.trim();

  if (mode === 'save') {
    return (
      <PromptEditor
        view={view}
        initial={{ payload: { prompt: typed } }}
        heading="Save as prompt"
        onClose={onClose}
      />
    );
  }

  const use = (prompt: CoachPrompt, filled: PromptDraft) => {
    const text = filled.render()?.prompt?.trim() ?? '';
    if (byteLength(typed) + byteLength(text) + 2 > MESSAGE_LIMIT) {
      return 'The coach reads up to 8,000 characters in one message. Paste a shorter part.';
    }
    const stable = (prompt.variables ?? []).filter((variable) => variable.remember);
    view.library.markUsed(
      prompt.id,
      Object.fromEntries(stable.map((variable) => [variable.key, filled.values[variable.key]])),
    );
    onInsert(text, promptBlanks(filled.segments(prompt.payload.prompt ?? '')));
    onClose();
    return undefined;
  };

  return (
    <>
      <TemplateSteps
        title="Start from a prompt"
        description="Pick one and fill in the gaps. It goes in your message box for you to send."
        gallery={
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
        }
        picked={picked}
        fillable={fillable}
        context={context}
        contextLabel="From what you have open"
        remembered={view.answers}
        nothingToFill="Nothing to fill in. This prompt is ready."
        renderPreview={(filled, focusField) => (
          <section
            aria-label="Your message"
            className="min-w-0 rounded-[var(--radius)] border border-edge bg-panel2/50 p-3"
          >
            <TemplateText
              segments={filled.segments(picked?.payload.prompt ?? '')}
              onPickGap={focusField}
              className="text-[13px] leading-relaxed"
            />
          </section>
        )}
        note={
          typed
            ? 'This goes below what you have typed. Nothing is sent yet.'
            : 'You can change it before you send it. Nothing is sent yet.'
        }
        useLabel="Put in message"
        onUse={(filled) => (picked ? use(picked, filled) : undefined)}
        onBack={() => setPicked(null)}
        onClose={onClose}
      />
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

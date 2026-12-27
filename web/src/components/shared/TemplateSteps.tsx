import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import {
  templateValueProblem,
  type TemplateDefinition,
  type TemplateValues,
} from '@linearbits/shared/templates';
import {
  TemplateFields,
  templateFieldId,
  useTemplateDraft,
  type TemplateDraft,
} from '@linearbits/shared/templates/ui';

type Fillable<TPayload> = Pick<TemplateDefinition<TPayload>, 'id' | 'payload' | 'variables'>;
type Values = Readonly<Record<string, string>>;

const NOT_PICKED: Fillable<null> = { id: '', payload: null };
const NONE_NEEDED: ReadonlySet<string> = new Set();

interface TemplateStepsProps<TPayload> {
  readonly title: string;
  readonly description: string;
  /** Stays mounted behind the fields, so its search and filter are there on Back. */
  readonly gallery: ReactNode;
  readonly picked: TemplateDefinition<TPayload> | null;
  /** The parts of `picked` its answers go into. Pass a stable object. */
  readonly fillable: Fillable<TPayload> | null;
  readonly context?: TemplateValues | undefined;
  readonly contextLabel?: string | undefined;
  readonly remembered: TemplateValues;
  /** Optional answers that would leave a gap in the result, given the others. */
  readonly needed?: ((values: Values) => ReadonlySet<string>) | undefined;
  readonly nothingToFill?: string | undefined;
  readonly renderPreview: (
    draft: TemplateDraft<TPayload | null>,
    focusField: (key: string) => void,
  ) => ReactNode;
  readonly note: string;
  readonly useLabel: string;
  /** Returns why it cannot be used yet, in words for the person. */
  readonly onUse: (draft: TemplateDraft<TPayload | null>) => string | undefined;
  readonly onBack: () => void;
  readonly onClose: () => void;
}

/**
 * Pick a template, then fill it in, in one dialog. The answers live above both steps:
 * Back keeps them, and closing asks before it throws them away.
 */
export function TemplateSteps<TPayload>({
  title,
  description,
  gallery,
  picked,
  fillable,
  context,
  contextLabel,
  remembered,
  needed,
  nothingToFill,
  renderPreview,
  note,
  useLabel,
  onUse,
  onBack,
  onClose,
}: TemplateStepsProps<TPayload>) {
  const titleId = useId();
  const prefix = useId();
  const draft = useTemplateDraft<TPayload | null>(fillable ?? NOT_PICKED, { context, remembered });
  const [checked, setChecked] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [leaving, setLeaving] = useState(false);
  /** Per template, because the draft keeps each one's answers apart. */
  const typed = useRef(new Set<string>());
  const typedKey = (key: string) => `${picked?.id ?? ''}:${key}`;
  /** Where each step was left, for Back and for "Keep editing". */
  const lastCard = useRef<HTMLElement | null>(null);
  const lastField = useRef<HTMLElement | null>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);

  const mustAnswer = needed?.(draft.values) ?? NONE_NEEDED;
  const variables = draft.variables.map((variable) =>
    mustAnswer.has(variable.key) ? { ...variable, optional: false } : variable,
  );
  const problems: Record<string, string> = {};
  for (const variable of variables) {
    const problem = templateValueProblem(variable, draft.values[variable.key] ?? '');
    if (problem) problems[variable.key] = problem;
  }
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(prefix, key))?.focus();

  const setValue = (key: string, value: string) => {
    if (value.trim()) typed.current.add(typedKey(key));
    else typed.current.delete(typedKey(key));
    setRefusal(undefined);
    draft.setValue(key, value);
  };
  const resetValue = (key: string) => {
    typed.current.delete(typedKey(key));
    setRefusal(undefined);
    draft.resetValue(key);
  };

  const pickedId = picked?.id;
  const arrive = useEffectEvent(() => {
    const [first] = variables;
    if (first) focusField(first.key);
    else primaryButton.current?.focus();
  });
  useEffect(() => {
    if (pickedId === undefined) lastCard.current?.focus();
    else arrive();
  }, [pickedId]);

  const use = () => {
    const gap = variables.find((variable) => problems[variable.key]);
    if (gap) {
      setChecked(true);
      focusField(gap.key);
      return;
    }
    setRefusal(onUse(draft));
  };
  const back = () => {
    setChecked(false);
    setRefusal(undefined);
    onBack();
  };
  const stay = () => {
    setLeaving(false);
    (picked ? lastField : lastCard).current?.focus();
  };
  const leave = () => {
    if (leaving) stay();
    else if (typed.current.size > 0) setLeaving(true);
    else onClose();
  };

  return (
    <SectionedDialog open onClose={leave} size="xlarge" labelledBy={titleId}>
      <DialogHeader
        id={titleId}
        title={picked ? picked.title : title}
        description={picked ? (picked.when ?? picked.description) : description}
        onClose={leave}
      />
      <div
        hidden={picked !== null}
        className="min-h-0 flex-1 overflow-y-auto p-4"
        onFocusCapture={(event) => {
          lastCard.current = event.target as HTMLElement;
        }}
        // Safari does not focus a button that is clicked.
        onClickCapture={(event) => {
          lastCard.current = (event.target as Element).closest('button') ?? lastCard.current;
        }}
      >
        {gallery}
      </div>
      {picked ? (
        <div
          className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 md:grid-cols-2"
          onFocusCapture={(event) => {
            lastField.current = event.target as HTMLElement;
          }}
        >
          {variables.length > 0 ? (
            <TemplateFields
              idPrefix={prefix}
              variables={variables}
              resolved={draft.resolved}
              onChange={setValue}
              onReset={resetValue}
              contextLabel={contextLabel}
              {...(checked ? { problems } : {})}
            />
          ) : (
            <p className="m-0 text-[13px] text-ink2">{nothingToFill}</p>
          )}
          {renderPreview(draft, focusField)}
        </div>
      ) : null}
      {leaving ? (
        // Keyed, or React reuses the other footer's buttons and `autoFocus` never runs.
        <DialogFooter key="leave">
          <p role="alert" className="m-0 me-auto text-[13px] text-ink">
            Close without using a template? Your answers will be lost.
          </p>
          <Btn variant="danger" onClick={onClose}>
            Discard answers
          </Btn>
          <Btn autoFocus variant="primary" onClick={stay}>
            Keep editing
          </Btn>
        </DialogFooter>
      ) : picked ? (
        <DialogFooter key="use">
          <p
            className={`m-0 me-auto text-[12px] ${refusal ? 'text-bad' : 'text-ink2'}`}
            role={refusal ? 'alert' : undefined}
          >
            {refusal ?? note}
          </p>
          <Btn variant="quiet" onClick={back}>
            <ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            Back
          </Btn>
          <Btn ref={primaryButton} variant="primary" onClick={use}>
            {useLabel}
          </Btn>
        </DialogFooter>
      ) : null}
    </SectionedDialog>
  );
}

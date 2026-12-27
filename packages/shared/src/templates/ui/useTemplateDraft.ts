import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { TemplateFormatOptions } from '../format';
import { renderTemplatePayload, renderTemplateSegments } from '../render';
import type {
  TemplateDefinition,
  TemplateSegment,
  TemplateValues,
  TemplateVariable,
} from '../types';
import {
  plainTemplateValues,
  resolveTemplateValues,
  templateValueProblem,
  templateVariables,
  type ResolvedTemplateValue,
} from '../values';

export interface TemplateDraftOptions extends TemplateFormatOptions {
  /** What the app knows about the open record and the person. */
  readonly context?: TemplateValues | undefined;
  readonly remembered?: TemplateValues | undefined;
  /** Where the answers live. Pass the ones of a parent that outlives the fields, so Back keeps them. */
  readonly answers?: TemplateAnswers | undefined;
}

export interface TemplateDraft<TPayload> {
  readonly variables: readonly TemplateVariable[];
  readonly resolved: Readonly<Record<string, ResolvedTemplateValue>>;
  readonly values: Readonly<Record<string, string>>;
  /** Required variables with no usable value yet. */
  readonly unfinished: readonly TemplateVariable[];
  readonly problems: Readonly<Record<string, string>>;
  setValue(key: string, value: string): void;
  /** Go back to what the app filled in. */
  resetValue(key: string): void;
  resetAll(): void;
  segments(text: string): TemplateSegment[];
  /** The finished payload. Gaps stay as `[[Label]]`, so an unfinished send is still caught. */
  render(): TPayload;
}

type Answers = Readonly<Record<string, string>>;
const NO_ANSWERS: Answers = {};

export interface TemplateAnswers {
  /** By template, because the same key can ask for something else in the next one. */
  readonly given: Readonly<Record<string, Answers>>;
  readonly aboutWriter: Answers;
  /** Something would be lost if the dialog closed now. */
  readonly answered: boolean;
  readonly setGiven: Dispatch<SetStateAction<Readonly<Record<string, Answers>>>>;
  readonly setAboutWriter: Dispatch<SetStateAction<Answers>>;
}

/** What a person answered in one opening of a dialog, whichever template they are looking at. */
export function useTemplateAnswers(): TemplateAnswers {
  const [given, setGiven] = useState<Readonly<Record<string, Answers>>>({});
  const [aboutWriter, setAboutWriter] = useState<Answers>(NO_ANSWERS);
  return useMemo(
    () => ({
      given,
      aboutWriter,
      answered: [aboutWriter, ...Object.values(given)].some((answers) =>
        Object.values(answers).some((value) => value.trim() !== ''),
      ),
      setGiven,
      setAboutWriter,
    }),
    [aboutWriter, given],
  );
}

const without = (answers: Answers, key: string): Answers =>
  Object.fromEntries(Object.entries(answers).filter(([item]) => item !== key));

/**
 * One template being filled in: its fields, where each value came from, and the result.
 *
 * An answer belongs to the template it was typed in, because the same key can ask for
 * something else in the next one. Only facts about the writer (`remember`) hold in all of them.
 */
export function useTemplateDraft<TPayload>(
  template: Pick<TemplateDefinition<TPayload>, 'id' | 'payload' | 'variables'>,
  { context, remembered, answers, locale, currency, now }: TemplateDraftOptions = {},
): TemplateDraft<TPayload> {
  const own = useTemplateAnswers();
  const { given, aboutWriter, setGiven, setAboutWriter } = answers ?? own;
  const variables = useMemo(
    () => templateVariables({ payload: template.payload, variables: template.variables }),
    [template.payload, template.variables],
  );
  const { id } = template;
  const shared = useMemo(
    () => new Set(variables.filter((item) => item.remember).map((item) => item.key)),
    [variables],
  );
  const typed = useMemo(
    () => ({
      ...Object.fromEntries(Object.entries(aboutWriter).filter(([key]) => shared.has(key))),
      ...given[id],
    }),
    [aboutWriter, given, id, shared],
  );
  const setValue = useCallback(
    (key: string, value: string) => {
      if (shared.has(key)) setAboutWriter((prev) => ({ ...prev, [key]: value }));
      else setGiven((prev) => ({ ...prev, [id]: { ...prev[id], [key]: value } }));
    },
    [id, setAboutWriter, setGiven, shared],
  );
  const resetValue = useCallback(
    (key: string) => {
      setAboutWriter((prev) => without(prev, key));
      setGiven((prev) => ({ ...prev, [id]: without(prev[id] ?? NO_ANSWERS, key) }));
    },
    [id, setAboutWriter, setGiven],
  );
  const resetAll = useCallback(() => {
    setGiven({});
    setAboutWriter(NO_ANSWERS);
  }, [setAboutWriter, setGiven]);

  return useMemo(() => {
    const format = { locale, currency, now };
    const resolved = resolveTemplateValues({ variables, typed, context, remembered, ...format });
    const values = plainTemplateValues(resolved);
    const problems: Record<string, string> = {};
    for (const variable of variables) {
      const problem = templateValueProblem(variable, values[variable.key] ?? '', format);
      if (problem) problems[variable.key] = problem;
    }
    const options = { ...format, variables };
    return {
      variables,
      resolved,
      values,
      problems,
      unfinished: variables.filter((variable) => problems[variable.key] !== undefined),
      setValue,
      resetValue,
      resetAll,
      segments: (text) => renderTemplateSegments(text, values, options),
      render: () => renderTemplatePayload(template.payload, values, options),
    };
  }, [
    context,
    currency,
    locale,
    now,
    remembered,
    resetAll,
    resetValue,
    setValue,
    template.payload,
    typed,
    variables,
  ]);
}

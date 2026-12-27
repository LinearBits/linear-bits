/**
 * One template model for every LinearBits app: a message, a form preset or a
 * whole record, with typed variables that fill themselves where they can.
 */
export const TEMPLATE_VARIABLE_TYPES = [
  'text',
  'longText',
  'number',
  'money',
  'percent',
  'date',
  'time',
  'email',
  'phone',
  'url',
  'choice',
  'toggle',
] as const;

export type TemplateVariableType = (typeof TEMPLATE_VARIABLE_TYPES)[number];

export interface TemplateOption {
  readonly value: string;
  readonly label?: string | undefined;
}

export interface TemplateVariable {
  /** The name used in the text: `{{company}}`. */
  readonly key: string;
  readonly label: string;
  readonly type?: TemplateVariableType | undefined;
  /** An example shown in the empty input. It is never written into the result. */
  readonly placeholder?: string | undefined;
  /** A value to start from. `@today+7d` and friends are worked out when used. */
  readonly defaultValue?: string | undefined;
  /** Ready answers. For `choice` they are the only answers; elsewhere they are suggestions. */
  readonly options?: readonly TemplateOption[] | undefined;
  readonly help?: string | undefined;
  readonly optional?: boolean | undefined;
  /** Names in the host's context that can fill this, best first. Defaults to the key. */
  readonly sources?: readonly string[] | undefined;
  readonly group?: string | undefined;
  /**
   * Offer the last answer next time. Only for facts about the writer, such as a
   * sign-off or a notice period: a remembered client name would reach the wrong person.
   */
  readonly remember?: boolean | undefined;
}

export type TemplateValues = Readonly<Record<string, string | undefined>>;

export interface TemplateDefinition<TPayload = unknown> {
  readonly id: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly category?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  /** When to reach for it, in one short phrase. */
  readonly when?: string | undefined;
  /** Any JSON value. Every string inside it may hold variables. */
  readonly payload: TPayload;
  readonly variables?: readonly TemplateVariable[] | undefined;
}

/** A template a person made or changed. */
export interface SavedTemplate<TPayload = unknown> extends TemplateDefinition<TPayload> {
  readonly surface: string;
  readonly favorite?: boolean | undefined;
  /** The built-in template it started from. */
  readonly basedOn?: string | undefined;
  readonly useCount?: number | undefined;
  readonly lastUsedAt?: string | undefined;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type TemplateSegmentKind = 'text' | 'value' | 'missing';

export interface TemplateSegment {
  readonly kind: TemplateSegmentKind;
  readonly text: string;
  /** Set for `value` and `missing`. */
  readonly key?: string | undefined;
}

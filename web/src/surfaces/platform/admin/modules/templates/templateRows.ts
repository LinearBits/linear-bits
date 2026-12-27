import {
  PLAINTEXT_TEMPLATE_ID,
  type MailMessageSpec,
  type MailRegistrySnapshot,
  type MailTemplateSpec,
  type MailTemplateVariable,
} from './templatesApi';
import { IN_APP_TEMPLATE_GROUPS, type InAppTemplateGroup } from './inAppTemplates';
import { countLabel } from '@/lib/utils/plural';

/**
 * One flat row type over three genuinely different things — a compiled mail
 * template, a concrete message sent through one, and a group of in-app
 * templates — so the registry can be searched, filtered, and sorted as a single
 * list.
 *
 * Flattening is the whole point. An operator asking "do we email people when a
 * card fails?" should not first have to know that the answer lives in a message
 * composed at a Stripe webhook rather than in a template file.
 */

export type TemplateRowKind = 'template' | 'message' | 'in-app';

export type TemplateRow = {
  /** Unique across kinds — `kind:id`. Ids collide between the two mail kinds. */
  key: string;
  kind: TemplateRowKind;
  id: string;
  name: string;
  category: string;
  /** Who receives or uses it. */
  audience: string;
  /** How it is rendered, in operator language. */
  engine: string;
  /** Literal subject, or the rule when composed. Empty for in-app rows. */
  subject: string;
  /** What causes it to be used. */
  trigger: string;
  description: string;
  /** Repo-relative source path. */
  sourcePath: string;
  repo: 'linear-pad' | 'web';
  notes: string;
  variables: MailTemplateVariable[];
  /** Whether the API can render a sample of this row. */
  previewable: boolean;
  /** For a message: the template it renders through. Empty when plain text. */
  templateId: string;
  /** For a template: the ids of messages that render through it. */
  usedBy: string[];
  /** For an in-app group: the shipped entry ids. */
  entries: readonly string[];
  /** Admin route where this is edited, or null when it is code-only. */
  editorPath: string | null;
  /** Lower-cased haystack for the search box. */
  haystack: string;
};

const CATEGORY_LABELS: Record<string, string> = {
  security: 'Security',
  account: 'Account',
  billing: 'Billing',
  support: 'Support',
  notification: 'Notification',
  growth: 'Growth & Engagement',
  jobs: 'Jobs',
  internal: 'Internal',
  learning: 'Learning',
  interview: 'Interview',
  scheduling: 'Scheduling',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

// Singular names one row; plural heads a group of N. One label served both and
// produced "Email message · 2" above a list of two.
const KIND_LABELS: Record<TemplateRowKind, { one: string; many: string }> = {
  template: { one: 'Email template', many: 'Email templates' },
  message: { one: 'Email message', many: 'Email messages' },
  'in-app': { one: 'In-app template', many: 'In-app templates' },
};

/** Names one row's kind. */
export function kindLabel(kind: TemplateRowKind): string {
  return KIND_LABELS[kind].one;
}

/** Names a heading over a group of that kind. */
export function kindGroupLabel(kind: TemplateRowKind): string {
  return KIND_LABELS[kind].many;
}

const AUDIENCE_LABELS: Record<string, string> = {
  customer: 'Customers',
  internal: 'Our own inbox',
  learner: 'Learners',
  interviewer: 'Interviewers',
  operator: 'Operators',
  member: 'Members',
};

/** Names an audience for the filter. Unknown values pass through unchanged. */
export function audienceLabel(audience: string): string {
  return AUDIENCE_LABELS[audience] ?? audience;
}

/** Which category an in-app group belongs to, for the shared filter. */
function inAppCategory(group: InAppTemplateGroup): string {
  return group.category ?? (group.audience === 'interviewer' ? 'interview' : 'learning');
}

function haystackOf(parts: (string | readonly string[] | undefined)[]): string {
  return parts
    .flatMap((part) => (Array.isArray(part) ? part : [part]))
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join(' ')
    .toLowerCase();
}

function templateRow(spec: MailTemplateSpec, messages: MailMessageSpec[]): TemplateRow {
  const usedBy = messages.filter((m) => m.templateId === spec.id).map((m) => m.id);
  // The console ships separately from the API, so an older build can answer
  // without `variables`. Reading it unguarded took the whole module down with a
  // TypeError instead of degrading to a registry that lists fewer details.
  const variables = Array.isArray(spec.variables) ? spec.variables : [];
  return {
    key: `template:${spec.id}`,
    kind: 'template',
    id: spec.id,
    name: spec.name,
    category: spec.category,
    audience: 'customer',
    engine: 'Go html/template',
    subject: '',
    trigger:
      usedBy.length > 0
        ? `Rendered by ${countLabel(usedBy.length, 'message')}.`
        : 'No message in this service renders through it.',
    description: spec.description,
    sourcePath: spec.sourcePath,
    repo: 'linear-pad',
    notes: `Data struct: ${spec.dataType}`,
    variables,
    previewable: true,
    templateId: '',
    usedBy,
    entries: [],
    editorPath: null,
    haystack: haystackOf([
      spec.id,
      spec.name,
      spec.description,
      spec.dataType,
      spec.category,
      spec.sourcePath,
      variables.map((v) => `${v.name} ${v.description}`),
      usedBy,
    ]),
  };
}

function messageRow(spec: MailMessageSpec, templates: MailTemplateSpec[]): TemplateRow {
  const plain = spec.templateId === PLAINTEXT_TEMPLATE_ID;
  const parent = plain ? undefined : templates.find((t) => t.id === spec.templateId);
  const variables = Array.isArray(parent?.variables) ? parent.variables : [];
  return {
    key: `message:${spec.id}`,
    kind: 'message',
    id: spec.id,
    name: spec.name,
    category: spec.category,
    audience: spec.audience,
    engine: plain ? 'Plain text in the branded shell' : `Go html/template · ${spec.templateId}`,
    subject: spec.subject,
    trigger: spec.trigger,
    // A message's own copy is its subject and trigger; the parent template's
    // description explains the shell it arrives in, which is worth carrying.
    description: parent?.description ?? '',
    sourcePath: spec.sourcePath,
    repo: 'linear-pad',
    notes: spec.notes,
    variables,
    previewable: true,
    templateId: plain ? '' : spec.templateId,
    usedBy: [],
    entries: [],
    editorPath: null,
    haystack: haystackOf([
      spec.id,
      spec.name,
      spec.subject,
      spec.trigger,
      spec.notes,
      spec.category,
      spec.audience,
      spec.sourcePath,
      spec.templateId,
    ]),
  };
}

function inAppRow(group: InAppTemplateGroup): TemplateRow {
  return {
    key: `in-app:${group.id}`,
    kind: 'in-app',
    id: group.id,
    name: group.name,
    category: inAppCategory(group),
    audience: group.audience,
    engine: 'TypeScript definitions',
    subject: '',
    trigger: group.storage,
    description: group.description,
    sourcePath: group.sourcePath,
    repo: 'web',
    notes: group.notes,
    variables: [],
    // The mail API renders mail. These are data shapes the app consumes, not
    // documents — a "preview" would be a screenshot of a feature, not a render.
    previewable: false,
    templateId: '',
    usedBy: [],
    entries: group.entries,
    editorPath: group.editorPath,
    haystack: haystackOf([
      group.id,
      group.name,
      group.description,
      group.storage,
      group.notes,
      group.sourcePath,
      group.entries,
    ]),
  };
}

/**
 * Every template in the system as one list.
 *
 * A null snapshot means the mail registry has not loaded (or failed); the
 * in-app groups are local and always present, so the list degrades to those
 * rather than to nothing.
 */
export function buildTemplateRows(snapshot: MailRegistrySnapshot | null): TemplateRow[] {
  // Array-checked rather than nullish-defaulted for the same reason as
  // `variables` above: an older API may answer with the key missing entirely,
  // or with something that is not a list.
  const templates = Array.isArray(snapshot?.templates) ? snapshot.templates : [];
  const messages = Array.isArray(snapshot?.messages) ? snapshot.messages : [];
  return [
    ...templates.map((spec) => templateRow(spec, messages)),
    ...messages.map((spec) => messageRow(spec, templates)),
    ...IN_APP_TEMPLATE_GROUPS.map(inAppRow),
  ];
}

export type TemplateSort = 'name' | 'category' | 'kind';

export type TemplateFilter = {
  query: string;
  kind: TemplateRowKind | 'all';
  category: string;
  audience: string;
};

export const EMPTY_TEMPLATE_FILTER: TemplateFilter = {
  query: '',
  kind: 'all',
  category: 'all',
  audience: 'all',
};

export function isFilterActive(filter: TemplateFilter): boolean {
  return (
    filter.query.trim() !== '' ||
    filter.kind !== 'all' ||
    filter.category !== 'all' ||
    filter.audience !== 'all'
  );
}

/**
 * Search matches every term, not the whole phrase.
 *
 * "reset password" and "password reset" are the same question, and an operator
 * typing the one the product does not use should not be told there is no such
 * template.
 */
export function filterTemplateRows(
  rows: readonly TemplateRow[],
  filter: TemplateFilter,
): TemplateRow[] {
  const terms = filter.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (filter.kind !== 'all' && row.kind !== filter.kind) return false;
    if (filter.category !== 'all' && row.category !== filter.category) return false;
    if (filter.audience !== 'all' && row.audience !== filter.audience) return false;
    return terms.every((term) => row.haystack.includes(term));
  });
}

const KIND_ORDER: Record<TemplateRowKind, number> = { message: 0, template: 1, 'in-app': 2 };

export function sortTemplateRows(rows: readonly TemplateRow[], sort: TemplateSort): TemplateRow[] {
  const out = [...rows];
  out.sort((a, b) => {
    if (sort === 'category') {
      const byCategory = a.category.localeCompare(b.category);
      if (byCategory !== 0) return byCategory;
    }
    if (sort === 'kind') {
      const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
      if (byKind !== 0) return byKind;
    }
    return a.name.localeCompare(b.name);
  });
  return out;
}

/** Rows grouped under a heading, in the order the sort produced. */
export function groupTemplateRows(
  rows: readonly TemplateRow[],
  sort: TemplateSort,
): { label: string; rows: TemplateRow[] }[] {
  const groups = new Map<string, TemplateRow[]>();
  for (const row of rows) {
    const label =
      sort === 'kind'
        ? kindGroupLabel(row.kind)
        : sort === 'category'
          ? categoryLabel(row.category)
          : 'All templates';
    const bucket = groups.get(label);
    if (bucket) bucket.push(row);
    else groups.set(label, [row]);
  }
  return [...groups.entries()].map(([label, grouped]) => ({ label, rows: grouped }));
}

/** Every category present in the rows, sorted for a `<select>`. */
export function templateCategories(rows: readonly TemplateRow[]): string[] {
  return [...new Set(rows.map((row) => row.category))].sort((a, b) =>
    categoryLabel(a).localeCompare(categoryLabel(b)),
  );
}

/** Every audience present in the rows, sorted for a `<select>`. */
export function templateAudiences(rows: readonly TemplateRow[]): string[] {
  return [...new Set(rows.map((row) => row.audience))].sort((a, b) =>
    audienceLabel(a).localeCompare(audienceLabel(b)),
  );
}

export type TemplateWarning = {
  id: string;
  severity: 'warn' | 'info';
  title: string;
  detail: string;
};

/**
 * What is worth an operator's attention about this registry.
 *
 * Deliberately not "problems". An unused template is a fact, not a bug, so the
 * panel states it and leaves the judgement to the person reading it.
 *
 * That row does not fire against today's catalog — every compiled template has
 * at least one message describing it, including the two whose only sender lives
 * in another service. It is kept because the condition it reports is a real one
 * the moment a message is deleted and its template is not.
 */
export function templateWarnings(
  rows: readonly TemplateRow[],
  delivery: MailRegistrySnapshot['delivery'] | null,
): TemplateWarning[] {
  const out: TemplateWarning[] = [];
  const mailRows = rows.filter((row) => row.repo === 'linear-pad');

  if (delivery && !delivery.configured) {
    out.push({
      id: 'delivery-unconfigured',
      severity: 'warn',
      title: 'Outbound email is not configured',
      detail: `None of the ${mailRows.length} email entries here can reach anyone on this deploy. Sends are logged and dropped until RESEND_API_KEY or SMTP_HOST is set alongside SMTP_FROM.`,
    });
  }

  if (delivery?.configured && !delivery.appBaseUrl) {
    out.push({
      id: 'no-app-base-url',
      severity: 'warn',
      title: 'No public app URL',
      detail:
        'The mail service resolved no app URL — it reads APP_BASE_URL, then APP_URL, so both are unset. Password resets are then not sent at all: the handler skips the send and still answers the request as if it succeeded, so the person waiting for the link is told nothing went wrong. The welcome email and the billing notices lose their action buttons.',
    });
  }

  if (delivery?.configured && !delivery.contactTo) {
    out.push({
      id: 'no-contact-inbox',
      severity: 'warn',
      title: 'No operations inbox',
      detail:
        'CONTACT_TO_EMAIL is unset, so contact-form submissions and feedback reports have nowhere to land.',
    });
  }

  for (const row of rows) {
    if (row.kind !== 'template' || row.usedBy.length > 0) continue;
    out.push({
      id: `unused-${row.id}`,
      severity: 'info',
      title: `${row.name} is not used by any message`,
      detail:
        'The template compiles and previews, but nothing in this service renders it. That is expected for a template another app sends, and a leftover otherwise.',
    });
  }

  return out;
}

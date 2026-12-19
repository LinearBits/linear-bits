import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

/**
 * The mail registry as the API reports it.
 *
 * Every field mirrors `shared/mail.TemplateSpec` / `mail.MessageSpec` in the Go
 * service, which is hand-written beside the templates themselves and guarded by
 * `TestCatalogCoversEveryTemplate`. That is the reason this module reads a live
 * endpoint instead of shipping a mirrored copy: a mirror would be a second
 * source of truth for copy that goes to customers, and the console would
 * confidently show an operator the wrong dunning notice the first time someone
 * edited the Go side.
 */

type MailTemplateCategory =
  | 'security'
  | 'account'
  | 'billing'
  | 'support'
  | 'notification'
  | 'jobs'
  | 'internal';

export type MailTemplateVariable = {
  name: string;
  type: string;
  description: string;
  /** False for a variable the template guards with `{{if}}`. */
  required?: boolean;
};

/** One compiled `html/template` in the Go mailer. */
export type MailTemplateSpec = {
  id: string;
  name: string;
  category: MailTemplateCategory;
  description: string;
  dataType: string;
  sourcePath: string;
  variables: MailTemplateVariable[];
};

/** One concrete email the product sends, rendered through a template. */
export type MailMessageSpec = {
  id: string;
  name: string;
  category: MailTemplateCategory;
  /** `__plaintext__` for a body composed at the call site and wrapped, not templated. */
  templateId: string;
  audience: 'customer' | 'internal';
  trigger: string;
  subject: string;
  sourcePath: string;
  notes: string;
};

/**
 * How outbound mail is configured on the deploy answering this request.
 *
 * A registry that lists twenty messages while `configured` is false is telling
 * an operator something false by omission — none of them can reach anyone.
 */
type MailDeliveryStatus = {
  configured: boolean;
  provider: string;
  from: string;
  contactTo: string;
  appBaseUrl: string;
};

export type MailRegistrySnapshot = {
  templates: MailTemplateSpec[];
  messages: MailMessageSpec[];
  delivery: MailDeliveryStatus;
};

export type MailPreview = {
  id: string;
  /** Fully-formed email HTML, rendered server-side with catalog sample data. */
  html: string;
};

/** The sentinel `templateId` for a plain-text message body. */
export const PLAINTEXT_TEMPLATE_ID = '__plaintext__';

export async function fetchMailRegistry(): Promise<FetchResult<MailRegistrySnapshot>> {
  const res = await platformFetchStatus<MailRegistrySnapshot>('/api/admin/templates');
  if (!res.ok) return res;
  const { templates, messages, delivery } = res.data ?? {};
  if (
    !Array.isArray(templates) ||
    !Array.isArray(messages) ||
    !delivery ||
    typeof delivery.configured !== 'boolean' ||
    typeof delivery.provider !== 'string' ||
    typeof delivery.from !== 'string' ||
    typeof delivery.contactTo !== 'string' ||
    typeof delivery.appBaseUrl !== 'string'
  ) {
    return { ok: false, status: res.status, error: 'Mail registry response is invalid.' };
  }
  return res;
}

/**
 * Renders one catalog entry with its sample data, server-side.
 *
 * The preview is rendered where the template is compiled, not re-implemented
 * here: a TypeScript re-render of Go's `html/template` would diverge on the
 * first `{{if}}` and quietly show an operator a mail nobody ever receives.
 */
export async function fetchMailPreview(
  kind: 'template' | 'message',
  id: string,
): Promise<FetchResult<MailPreview>> {
  const query = new URLSearchParams({ kind, id });
  const res = await platformFetchStatus<MailPreview>(
    `/api/admin/templates/preview?${query.toString()}`,
  );
  if (!res.ok) return res;
  if (res.data?.id !== id || typeof res.data.html !== 'string' || !res.data.html.trim()) {
    return { ok: false, status: res.status, error: 'Mail preview response is invalid.' };
  }
  return res;
}

export type MailTestSend = {
  id: string;
  kind: 'template' | 'message';
  /** The operator's own address — the only inbox this route can reach. */
  to: string;
  subject: string;
};

/**
 * Mails one catalog entry, rendered with its sample data, to the signed-in
 * operator. There is no recipient argument on purpose: the server sends only to
 * the caller's own address, so this can never put branded mail in a customer's
 * inbox. 429 carries the wait; 503 means outbound mail is not configured.
 */
export async function sendMailTest(
  kind: 'template' | 'message',
  id: string,
): Promise<FetchResult<MailTestSend>> {
  const res = await platformAuthRequest<MailTestSend>(
    `/api/admin/templates/${encodeURIComponent(id)}/test-send`,
    { method: 'POST', body: JSON.stringify({ kind }) },
  );
  if (!res.ok) return res;
  if (typeof res.data?.to !== 'string' || typeof res.data.subject !== 'string') {
    return { ok: false, status: res.status, error: 'Test send response is invalid.' };
  }
  return res;
}

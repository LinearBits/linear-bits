/** A real but minimal address check, so obviously bad input skips the round trip. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ContactField = 'name' | 'email' | 'message';

type ContactValues = Readonly<Record<ContactField, string>>;

export type ContactErrors = Partial<Record<ContactField, string>>;

/** The contact form's fields, trimmed. */
export function readContactForm(form: HTMLFormElement): ContactValues {
  const data = new FormData(form);
  const text = (name: ContactField) => {
    const value = data.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return { name: text('name'), email: text('email'), message: text('message') };
}

/** The server's limits (`POST /api/company/contact`), which it counts in UTF-8 bytes. */
const CONTACT_LIMITS = { name: 120, email: 200, minMessage: 4, message: 4000 } as const;

const utf8Length = (value: string) => new TextEncoder().encode(value).length;

/** One message per field that is missing or malformed; empty when the note can go. */
export function contactErrors(values: ContactValues): ContactErrors {
  const errors: ContactErrors = {};
  if (!values.name) errors.name = 'Enter your name.';
  else if (utf8Length(values.name) > CONTACT_LIMITS.name) errors.name = 'Shorten your name.';
  if (!values.email) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(values.email) || utf8Length(values.email) > CONTACT_LIMITS.email) {
    errors.email = 'Enter a valid email address, like ada@example.com.';
  }
  const message = utf8Length(values.message);
  if (!values.message) errors.message = 'Write a short message.';
  else if (message < CONTACT_LIMITS.minMessage) errors.message = 'Write a few more words.';
  else if (message > CONTACT_LIMITS.message) {
    errors.message = 'Shorten the message: it is too long to send.';
  }
  return errors;
}

export const INVITE_BATCH = 100;

const EMAIL = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/;

/** Reads pasted addresses: one per line, comma lists, or `Name <address>`. */
export function parseInviteEmails(text: string): { emails: string[]; invalid: string[] } {
  const emails = new Set<string>();
  const invalid: string[] = [];
  for (const entry of text.split(/[\n,;]+/)) {
    const value = entry.trim();
    if (!value) continue;
    const bracketed = /<([^<>]+)>\s*$/.exec(value)?.[1];
    const parts = bracketed ? [bracketed.trim()] : value.split(/\s+/);
    for (const part of parts) {
      if (EMAIL.test(part)) emails.add(part.toLowerCase());
      else invalid.push(part);
    }
  }
  return { emails: [...emails], invalid };
}

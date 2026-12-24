/**
 * Text as a person reads it. A name can hold double spaces or marks nobody can
 * see (common around Arabic names), and nobody could type those back.
 */
export function readableText(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFKC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What to type before a loss nobody can undo. Never blank: an empty box would match a blank name. */
export function confirmPhrase(name: string | null | undefined): string {
  return readableText(name) || 'confirm';
}

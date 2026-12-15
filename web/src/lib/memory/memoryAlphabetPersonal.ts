export interface MemoryAlphabetPersonal {
  pegId: string;
  name: string;
  emoji: string;
  why: string;
}

export const MEMORY_ALPHABET_PERSONAL_LIMITS = { name: 60, emoji: 24, why: 240 } as const;
const PREFIX = 'custom:v1:';
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const PEG_ID = /^(?:n[0-9]|[a-z])$/;
const EMOJI =
  /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f|\u20e3|[#*0-9])+$/u;

function hasControlCharacter(value: string): boolean {
  return [...value].some(
    (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
  );
}

function validatedPersonal(value: unknown): MemoryAlphabetPersonal | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entry = value as Record<string, unknown>;
  if (typeof entry.pegId !== 'string' || !PEG_ID.test(entry.pegId)) return undefined;
  if (
    typeof entry.name !== 'string' ||
    typeof entry.emoji !== 'string' ||
    typeof entry.why !== 'string'
  )
    return undefined;
  const name = entry.name.trim();
  const emoji = entry.emoji.trim();
  const why = entry.why.trim();
  if (!name || name.length > MEMORY_ALPHABET_PERSONAL_LIMITS.name || hasControlCharacter(name))
    return undefined;
  if (!emoji || emoji.length > MEMORY_ALPHABET_PERSONAL_LIMITS.emoji || !EMOJI.test(emoji))
    return undefined;
  if (why.length > MEMORY_ALPHABET_PERSONAL_LIMITS.why || hasControlCharacter(why))
    return undefined;
  return { pegId: entry.pegId, name, emoji, why };
}

export function encodeMemoryAlphabetPersonal(
  pegId: string,
  personal: Omit<MemoryAlphabetPersonal, 'pegId'>,
): string | undefined {
  const entry = validatedPersonal({ ...personal, pegId });
  if (!entry) return undefined;
  const bytes = new TextEncoder().encode(JSON.stringify(entry));
  const payload = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
  return `${PREFIX}${payload}`;
}

export function decodeMemoryAlphabetPersonal(value: unknown): MemoryAlphabetPersonal | undefined {
  if (typeof value !== 'string' || !value.startsWith(PREFIX) || value.length > 4000)
    return undefined;
  try {
    const encoded = value.slice(PREFIX.length).replaceAll('-', '+').replaceAll('_', '/');
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    return validatedPersonal(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch {
    return undefined;
  }
}

export function isMemoryAlphabetOptionId(value: unknown): value is string {
  return (
    typeof value === 'string' && (SLUG.test(value) || Boolean(decodeMemoryAlphabetPersonal(value)))
  );
}

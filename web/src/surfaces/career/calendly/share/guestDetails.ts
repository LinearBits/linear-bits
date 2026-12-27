/** Keeps one guest's details in one guest's message: out of the gaps, the next link and the library. */
import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import { templateVariables, type TemplateVariable } from '@linearbits/shared/templates';
import { INVITE_VARIABLES, type InvitePayload } from './inviteTemplates';

export interface GuestDetails {
  readonly link: string;
  readonly names: readonly string[];
  readonly emails: readonly string[];
}

const inBoth = (payload: InvitePayload, change: (text: string) => string): InvitePayload => ({
  subject: change(payload.subject),
  body: change(payload.body),
});

/** A printed guest name with no fallback of its own. */
const NAME = String.raw`\{\{\s*guest\s*(?:\|(?:(?!default)[^{}\n])*)?\}\}`;
const GREETING = new RegExp(
  `^(hi|hello|hey|dear|good (?:morning|afternoon|evening)) (${NAME})(?=[,!.:،]|$)`,
  'gimu',
);
const GREETING_LINE = new RegExp(`^(\\p{L}+(?: \\p{L}+)?) (${NAME})(?=[,!:،][^\\S\\n]*$)`, 'gmu');
const CALLED_FIRST = new RegExp(`^(${NAME}), (\\p{L})`, 'gmu');
const CALLED_LAST = new RegExp(`, (${NAME})(?=[.!?]|$)`, 'gmu');

/** The guest's name is optional, so where a message only calls them by it, it reads right without. */
export function readsWithoutGuest(payload: InvitePayload): InvitePayload {
  return inBoth(payload, (text) =>
    text
      .replace(GREETING, (_all, word: string, name: string) =>
        word.toLowerCase() === 'dear'
          ? `{{#if guest}}${word} ${name}{{else}}Hello{{/if}}`
          : `${word}{{#if guest}} ${name}{{/if}}`,
      )
      .replace(GREETING_LINE, '$1{{#if guest}} $2{{/if}}')
      .replace(
        CALLED_FIRST,
        (_all, name: string, letter: string) =>
          `{{#if guest}}${name}, ${letter}{{else}}${letter.toLocaleUpperCase()}{{/if}}`,
      )
      .replace(CALLED_LAST, '{{#if guest}}, $1{{/if}}'),
  );
}

/** This booking link, whoever's details it carries. */
function linkPattern(link: string): RegExp {
  const page = escapeRegExp(link.split(/[?#]/)[0]!);
  return new RegExp(`${page}(?![\\w/-])(?:\\?[^\\s<>"')\\]]*[^\\s<>"')\\].,;:!?])?`, 'g');
}

/** Written wording with its booking link brought up to date. */
export const relinked = (payload: InvitePayload, link: string): InvitePayload =>
  inBoth(payload, (text) => text.replace(linkPattern(link), () => link));

const outsideTags = (text: string, pattern: RegExp, tag: string) =>
  text
    .split(/(\{\{[^{}\n]*\}\})/)
    .map((part, index) => (index % 2 ? part : part.replace(pattern, () => tag)))
    .join('');

function withoutContact(text: string, { link, emails }: GuestDetails): string {
  return emails
    .map((email) => email.trim())
    .filter(Boolean)
    .reduce(
      (current, email) =>
        outsideTags(
          current,
          new RegExp(`(?<![\\w.+-])${escapeRegExp(email)}(?![\\w-])`, 'gi'),
          '{{guest_email}}',
        ),
      outsideTags(text, linkPattern(link), '{{link}}'),
    );
}

function withoutNames(text: string, names: readonly string[]): string {
  const known = names.flatMap((name) => {
    const words = name.trim().split(/\s+/);
    if (words.length === 1) return [[words[0]!, '{{guest}}'] as const];
    return [
      [words.join(' '), '{{guest}}'] as const,
      [words[0]!, '{{guest | first}}'] as const,
      [words.at(-1)!, '{{guest | last}}'] as const,
    ];
  });
  return known
    .filter(([words]) => words.length > 1)
    .sort(([a], [b]) => b.length - a.length)
    .reduce((current, [words, tag]) => {
      const pattern = new RegExp(
        `(?<![\\p{L}\\p{N}_])${escapeRegExp(words)}(?![\\p{L}\\p{N}_])`,
        'gu',
      );
      return outsideTags(current, pattern, tag);
    }, text);
}

/** Finished wording as the start of a template: the link and the guest become blanks to fill. */
export const inviteAsTemplate = (payload: InvitePayload, guest: GuestDetails): InvitePayload =>
  inBoth(payload, (text) => withoutNames(withoutContact(text, guest), guest.names));

/**
 * What the library may keep. Names stay as the author wrote them ("Will" is also a word); the
 * link, the email and the examples left behind by a filled-in blank go.
 */
export function inviteToKeep(
  payload: InvitePayload,
  variables: readonly TemplateVariable[],
  guest: GuestDetails,
): { readonly payload: InvitePayload; readonly variables: TemplateVariable[] } {
  const kept = inBoth(payload, (text) => withoutContact(text, guest));
  const described = variables.map((variable) => {
    const example = variable.placeholder ?? '';
    if (withoutNames(withoutContact(example, guest), guest.names) === example) return variable;
    const own = INVITE_VARIABLES.find((item) => item.key === variable.key);
    return { ...variable, placeholder: own?.placeholder };
  });
  const others = INVITE_VARIABLES.filter((item) => !variables.some(({ key }) => key === item.key));
  return {
    payload: kept,
    variables: templateVariables({ payload: kept, variables: [...described, ...others] }),
  };
}

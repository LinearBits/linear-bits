import { templateStrings } from './render';
import type { TemplateDefinition } from './types';

const fold = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();

interface Haystack {
  readonly title: string;
  readonly about: string;
  readonly body: string;
}

const haystacks = new WeakMap<TemplateDefinition, Haystack>();

function haystackOf(template: TemplateDefinition): Haystack {
  const known = haystacks.get(template);
  if (known) return known;
  const made: Haystack = {
    title: fold(template.title),
    about: fold(
      [template.description, template.when, template.category, ...(template.tags ?? [])]
        .filter(Boolean)
        .join(' '),
    ),
    body: fold(templateStrings(template.payload).join(' ')),
  };
  haystacks.set(template, made);
  return made;
}

/** Templates holding every word typed, best match first; the given order breaks ties. */
export function searchTemplates<T extends TemplateDefinition>(
  templates: readonly T[],
  query: string,
): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...templates];
  const scored: { template: T; score: number; index: number }[] = [];
  templates.forEach((template, index) => {
    const text = haystackOf(template);
    let score = 0;
    for (const word of words) {
      if (text.title.startsWith(word)) score += 6;
      else if (text.title.includes(word)) score += 4;
      else if (text.about.includes(word)) score += 2;
      else if (text.body.includes(word)) score += 1;
      else return;
    }
    scored.push({ template, score, index });
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((item) => item.template);
}

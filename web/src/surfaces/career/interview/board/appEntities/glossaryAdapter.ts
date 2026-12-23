/**
 * Glossary terms: the Studio glossary's definitions (invariant, amortized
 * cost…). A term has no page of its own, so the card is the definition.
 */
import { BookAIcon } from 'lucide-react';
import type { AppEntityAdapter } from './appEntityTypes';
import { rankByText } from './appEntityText';

const loadGlossary = () => import('@/content/glossary').then((module) => module.GLOSSARY);

/** Terms are keyed by a slug of their name ("amortized-cost"). */
export function glossaryId(term: string): string {
  return term
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const glossaryAdapter: AppEntityAdapter = {
  type: 'glossary',
  label: 'Term',
  icon: BookAIcon,
  color: 'sun',
  load: async (id) => {
    const term = (await loadGlossary()).find((entry) => glossaryId(entry.term) === id);
    if (!term) return null;
    return {
      view: {
        title: term.term,
        subtitle: 'Glossary',
        blurb: term.def,
        facts: term.tags?.slice(0, 3).map((tag) => `#${tag}`) ?? [],
      },
      gate: { type: 'open' },
    };
  },
  href: () => null,
  search: async (query, limit) =>
    rankByText(await loadGlossary(), query, (term) => [term.term, term.def], limit).map((term) => ({
      type: 'glossary' as const,
      id: glossaryId(term.term),
      title: term.term,
      detail: 'Glossary term',
    })),
  parseUrl: () => null,
};

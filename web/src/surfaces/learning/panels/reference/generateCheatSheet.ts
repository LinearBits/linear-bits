import { patternsForTags, type PatternCard } from '@/content/patterns';
import { GLOSSARY } from '@/content/glossary';
import { copyText } from '@/platform/clipboard';

export interface CheatSheetInput {
  title: string;
  tags: readonly string[];
  /** Optional primary pattern id when known. */
  pattern?: string | undefined;
}

function glossaryHits(tags: readonly string[]) {
  const tagSet = new Set(tags.map((t) => t.toLowerCase()));
  return GLOSSARY.filter((term) => term.tags?.some((tag) => tagSet.has(tag.toLowerCase())));
}

function patternSection(card: PatternCard): string {
  const lines = [
    `### ${card.title}`,
    '',
    `**Idea.** ${card.idea}`,
    '',
    `**Use when.** ${card.whenToUse}`,
    '',
    `**Complexity.** ${card.complexity}`,
  ];
  if (card.pitfall) lines.push('', `**Pitfall.** ${card.pitfall}`);
  if (card.tradeoff) lines.push('', `**Tradeoff.** ${card.tradeoff}`);
  if (card.interviewTip) lines.push('', `**Interview tip.** ${card.interviewTip}`);
  return lines.join('\n');
}

/**
 * Light markdown cheat-sheet generator from the current problem's tags/pattern
 * plus glossary terms that share those tags.
 */
export function generateCheatSheet(input: CheatSheetInput): string {
  const tags = [...input.tags];
  if (input.pattern && !tags.includes(input.pattern)) tags.unshift(input.pattern);
  const cards = patternsForTags(tags);
  const glossary = glossaryHits(tags);

  const parts: string[] = [`# Cheat sheet — ${input.title}`, ''];

  if (tags.length) {
    parts.push(`Tags: ${tags.map((t) => `\`${t}\``).join(', ')}`, '');
  }

  if (cards.length) {
    parts.push('## Patterns', '');
    for (const card of cards) {
      parts.push(patternSection(card), '');
    }
  } else {
    parts.push('_No pattern cards matched these tags yet._', '');
  }

  if (glossary.length) {
    parts.push('## Glossary', '');
    for (const term of glossary) {
      parts.push(`- **${term.term}** — ${term.def}`);
    }
    parts.push('');
  }

  return parts.join('\n').trim() + '\n';
}

export async function copyCheatSheet(input: CheatSheetInput): Promise<boolean> {
  return copyText(generateCheatSheet(input));
}

import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

export type DictionaryOp =
  | { kind: 'search'; word: string }
  | { kind: 'suggest'; prefix: string; limit: number };

export function dictionaryTrace(
  words: readonly string[],
  ops: readonly DictionaryOp[],
): {
  steps: DesignLabStep[];
  results: (boolean | string[])[];
} {
  const nodes = new Set<string>();
  const terminals = new Set<string>();
  const steps: DesignLabStep[] = [];
  const results: (boolean | string[])[] = [];
  const state = (prefix: string): DesignLabStep['state'] => [
    { label: 'Complete words', value: [...terminals].sort().join('  ') || 'none yet' },
    { label: 'Trie compartments', value: [...nodes].sort().join('  ') || 'root only' },
    { label: 'Current path', value: prefix || 'root' },
  ];

  for (const word of words) {
    for (let at = 1; at <= word.length; at += 1) {
      const prefix = word.slice(0, at);
      const parent = word.slice(0, at - 1);
      const exists = nodes.has(prefix);
      choose(
        steps,
        `addWord(${JSON.stringify(word)})`,
        `Follow character ${JSON.stringify(word[at - 1])} from ${parent || 'root'}.`,
        state(parent),
        exists ? `Reuse child ${prefix}` : `Create child ${prefix}`,
        [
          exists ? `Create a duplicate ${prefix}` : `Skip missing child ${prefix}`,
          `Jump straight to ${word}`,
        ],
        `${prefix} is now the path for this character; sibling words keep sharing their prefix nodes.`,
        'A trie follows one character per edge and reuses existing prefix nodes.',
      );
      nodes.add(prefix);
    }
    choose(
      steps,
      `finish addWord(${JSON.stringify(word)})`,
      `What distinguishes ${word} from a prefix that is not a stored word?`,
      state(word),
      `Mark ${word} as a complete word`,
      [`Mark only ${word.slice(0, -1) || 'root'} as complete`, 'Leave this path as a prefix only'],
      `${word} now carries a terminal marker.`,
      'Only a terminal marker makes a full word searchable.',
    );
    terminals.add(word);
  }

  for (const op of ops) {
    const text = op.kind === 'search' ? op.word : op.prefix;
    let prefix = '';
    let present = true;
    for (const letter of text) {
      const next = prefix + letter;
      if (!nodes.has(next)) {
        choose(
          steps,
          `${op.kind}(${JSON.stringify(text)})`,
          `There is no ${JSON.stringify(letter)} child below ${prefix || 'root'}. What happens?`,
          state(prefix),
          'Stop at the missing child',
          [`Create child ${next} during this read`, `Claim ${text} exists anyway`],
          `The path ${next} does not exist; this read cannot walk farther.`,
          'Search and suggest never create trie nodes.',
        );
        present = false;
        break;
      }
      choose(
        steps,
        `${op.kind}(${JSON.stringify(text)})`,
        `The ${JSON.stringify(letter)} child exists below ${prefix || 'root'}. Which compartment is next?`,
        state(prefix),
        `Follow child ${next}`,
        ['Stop before the next character', `Jump directly to ${text}`],
        `The path is now ${next}.`,
        'One slash-free character edge advances the trie path.',
      );
      prefix = next;
    }
    if (op.kind === 'search') {
      const found = present && terminals.has(op.word);
      choose(
        steps,
        `search(${JSON.stringify(op.word)})`,
        `Does the reached node mark ${op.word} as a complete stored word?`,
        state(prefix),
        `Return ${found}`,
        [`Return ${!found}`, 'Return a prefix instead of a boolean'],
        found
          ? `${op.word} has a terminal marker.`
          : `${op.word} is missing or only a nonterminal prefix.`,
        'A path that exists without a terminal marker is not a whole word.',
      );
      results.push(found);
    } else {
      const suggestions = present
        ? [...terminals]
            .filter((word) => word.startsWith(op.prefix))
            .sort()
            .slice(0, op.limit)
        : [];
      choose(
        steps,
        `suggest(${JSON.stringify(op.prefix)}, ${op.limit})`,
        'What does a sorted DFS below this prefix return within the limit?',
        state(prefix),
        `Return ${JSON.stringify(suggestions)}`,
        [
          suggestions.length ? 'Return []' : `Return [${JSON.stringify(op.prefix)}]`,
          'Return every insertion without sorting or limit',
        ],
        `The prefix yields ${JSON.stringify(suggestions)} in lexical order.`,
        'Suggestions come only from terminal descendants, sorted and capped by limit.',
      );
      results.push(suggestions);
    }
  }
  return { steps, results };
}

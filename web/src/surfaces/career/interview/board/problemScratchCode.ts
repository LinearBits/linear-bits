import type { Item } from '@/content/types';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { getMultiScratches } from '@/store/persistence/multiScratchStore';
import type { IdeaNotePreset } from './ideaBoardDocument';

/** The learner's own Scratch code for a problem (their code pad, not a lesson snippet). */
export function problemScratchCode(problemId: string): { code: string; language: string } | null {
  const scratch = getMultiScratches().find(
    (item) => item.problemId === problemId && !item.snippet && item.type === 'code',
  );
  return scratch?.content.trim() ? { code: scratch.content, language: scratch.codeLang } : null;
}

/** A study canvas's scratch card: the learner's Scratch code, else a starter comment. */
export function scratchCardPreset(
  item: Pick<Item, 'id' | 'title'>,
  scratch: { code: string; language: string } | null = problemScratchCode(item.id),
): IdeaNotePreset {
  return {
    kind: 'code',
    title: 'My scratch',
    referenceId: item.id,
    color: 'mint',
    language: scratch?.language ?? DEFAULT_PROGRAMMING_LANGUAGE,
    body:
      scratch?.code ??
      `// ${item.title} — your attempt\n// Write it from memory, then check it against the replay.\n\n`,
    meta: { problem: item.id, scratch: true },
  };
}

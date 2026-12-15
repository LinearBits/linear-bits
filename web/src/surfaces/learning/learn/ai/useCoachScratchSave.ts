import { useRef, useState } from 'react';
import type { LearningAIHistoryEntry } from '@linearbits/shared/api/learningContracts';
import type { LearnerAiMode } from '@/platform/api/learningAi';
import {
  createScratch,
  getScratch,
  useMultiScratches,
} from '@/store/persistence/multiScratchStore';
import { actionLabel } from './aiCoachPresentation';

/**
 * "Save to scratch" for saved Coach answers: one pad per answer. A saved answer
 * reads as saved while its pad still exists in the current scratch scope, so
 * deleting the pad (or switching account) lets it be saved again.
 */
export function useCoachScratchSave(): {
  isSaved: (entryId: string) => boolean;
  save: (entry: LearningAIHistoryEntry, item: { id: string; title: string }) => void;
} {
  const scratches = useMultiScratches();
  const [padByEntry, setPadByEntry] = useState<Readonly<Record<string, string>>>({});
  // The guard reads the store synchronously: a second click delivered before the
  // re-render must not create a second pad.
  const padIds = useRef(new Map<string, string>());

  const isSaved = (entryId: string) => {
    const padId = padByEntry[entryId];
    return padId !== undefined && scratches.some((scratch) => scratch.id === padId);
  };

  const save = (entry: LearningAIHistoryEntry, item: { id: string; title: string }) => {
    const existing = padIds.current.get(entry.id);
    if (existing !== undefined && getScratch(existing)) return;
    const modeLabel =
      entry.mode === 'socratic_hint' && entry.hintLevel
        ? `Hint ${entry.hintLevel}`
        : actionLabel(entry.mode as LearnerAiMode);
    const pad = createScratch({
      title: `AI Coach · ${modeLabel} · ${item.title}`,
      type: 'markdown',
      content: `# ${modeLabel} — ${item.title}\n\n${entry.text}`,
      problemId: item.id,
      problemTitle: item.title,
      tags: ['ai-coach', entry.mode],
    });
    padIds.current.set(entry.id, pad.id);
    setPadByEntry((current) => ({ ...current, [entry.id]: pad.id }));
  };

  return { isSaved, save };
}

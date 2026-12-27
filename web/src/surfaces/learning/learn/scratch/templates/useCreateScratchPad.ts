import {
  confirmGuestScratchScope,
  createScratch,
  setVisitScratchNote,
} from '@/store/persistence/multiScratchStore';
import { noteBlocksJson } from '@/store/persistence/scratchNoteBlocks';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import type { ScratchPadSeed } from './scratchTemplateModel';

/**
 * Make a pad and open it in `pane`. A note needs a place to be saved: without
 * one it asks for an account, or keeps the text for this visit while the plan
 * is still loading.
 */
export function useCreateScratchPad(pane: number) {
  const { canSave, needsSignIn, planUnresolved, requireAccount } = usePersonalizationAccess();
  const guest = needsSignIn && !planUnresolved;
  const noteLocked = !canSave && !planUnresolved;

  /** The new pad's id, or null when nothing was made. */
  const createPad = ({ title, type, codeLang, tags, content }: ScratchPadSeed): string | null => {
    const note = type === 'markdown';
    if (note && noteLocked) {
      requireAccount();
      return null;
    }
    if (note && guest && !confirmGuestScratchScope()) return null;
    const visitOnly = note && !canSave;
    const created = createScratch(
      { title, type, codeLang, tags: [...tags], content: visitOnly ? '' : content },
      { pane },
    );
    if (visitOnly) setVisitScratchNote(created.id, noteBlocksJson(content));
    return created.id;
  };
  return { noteLocked, createPad };
}

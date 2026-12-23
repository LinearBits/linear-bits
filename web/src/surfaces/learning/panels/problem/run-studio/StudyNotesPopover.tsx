import { useCallback, useEffect, useRef, useState } from 'react';
import { NotebookPenIcon } from 'lucide-react';
import {
  getItemNote,
  setItemNote,
  subscribeItemNote,
  useNoteStaysOnDevice,
} from '@/store/persistence/notes';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';

/**
 * Quick study notes, persisted per problem. Shares storage with the workspace Notes
 * panel so insights captured while running code show up there too.
 */
export function StudyNotesPopover({ itemId }: { itemId: string }) {
  const { canSave } = usePersonalizationAccess();
  const [text, setText] = useState(() => getItemNote(itemId));
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const stayOnDevice = useNoteStaysOnDevice(itemId);

  const onChange = useCallback(
    (value: string) => {
      setText(value);
      setItemNote(itemId, value);
    },
    [itemId],
  );

  // Adopt a note rewritten by a server pull or another tab, unless this field is
  // the one being typed into — otherwise the stale buffer wins on next keystroke.
  // The body rides the event: the store is not yet committed when this fires.
  useEffect(
    () =>
      subscribeItemNote(itemId, (body) => {
        if (areaRef.current && document.activeElement === areaRef.current) return;
        setText(body ?? '');
      }),
    [itemId],
  );

  return (
    <ToolbarPopover
      icon={<NotebookPenIcon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
      label="Study notes"
      shortLabel="Notes"
      title="Study notes · saved per problem"
      active={canSave && text.trim().length > 0}
      wide
    >
      <div className="tal-run__notes">
        {!canSave ? (
          <p role="status">
            Your saved notes are unavailable until learning access can be verified.
          </p>
        ) : (
          <>
            <span className="tal-run__notes-label">Study notes</span>
            <textarea
              ref={areaRef}
              value={text}
              spellCheck={false}
              placeholder={'What tripped you up? What pattern does this use?'}
              aria-label="Study notes for this problem"
              onChange={(event) => onChange(event.target.value)}
            />
            <span className="tal-run__notes-hint">
              {stayOnDevice
                ? 'Over the 50 KB sync cap · saved on this device only'
                : 'Saved automatically · shared with the Notes panel'}
            </span>
            <SaveToAccountHint source="study-notes" what="study notes" />
          </>
        )}
      </div>
    </ToolbarPopover>
  );
}

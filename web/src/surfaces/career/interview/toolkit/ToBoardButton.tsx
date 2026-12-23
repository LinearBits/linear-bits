/**
 * One item from a tool (a poll, a note, a retro card) onto the open board as
 * a card: the same icon, push and feedback as every other "to board" button.
 * Click adds it beside what's on screen; drag drops it where it lands, or onto
 * a card to connect it there. Hidden on a page with no board.
 */
import { CheckIcon } from 'lucide-react';
import { writeToolCardsDrag, type PushNoteDetail } from '../board/boardPushEvents';
import { useBoardPush } from '../board/boardPushFeedback';
import { useRailSnapshot } from '../board/railSnapshot';
import { setToolDragImage } from '../board/toolDragImage';
import { TOOLKIT_ICONS } from './toolkitCatalog';
import { Btn } from './ui';

export function ToBoardButton({
  label,
  notes,
  disabled,
}: {
  /** What it adds, for the accessible name ("Add “Ship it?” to the board"). */
  label: string;
  notes: () => readonly PushNoteDetail[];
  disabled?: boolean | undefined;
}) {
  const { feedback, landed, push } = useBoardPush();
  const rail = useRailSnapshot();
  if (!rail.present) return null;
  const Icon = TOOLKIT_ICONS.results;
  const canDrag = !disabled && rail.canEdit !== false;
  return (
    <Btn
      size="sm"
      variant="ghost"
      className={feedback ? undefined : 'is-icon'}
      aria-label={label}
      title={canDrag ? `${label} — or drag it onto the board` : label}
      disabled={disabled}
      draggable={canDrag}
      onDragStart={(event) => {
        const cards = notes();
        if (!writeToolCardsDrag(event.dataTransfer, cards)) {
          event.preventDefault();
          return;
        }
        setToolDragImage(
          event.dataTransfer,
          cards[0]?.title ?? cards[0]?.body ?? label,
          cards.length,
        );
      }}
      onClick={() => push(notes())}
    >
      {landed ? <CheckIcon size={12} aria-hidden /> : <Icon size={12} aria-hidden />}
      {feedback ? <span role="status">{feedback}</span> : null}
    </Btn>
  );
}

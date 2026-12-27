import { chordHint } from '@/lib/utils/keyboard';
import { EyeIcon, LockIcon, ShieldCheckIcon } from 'lucide-react';
import type { IdeaNodeAction } from './ideaNodeTypes';
import type { IdeaBoardApi, IdeaBoardLayer } from './useIdeaBoardDocument';

/**
 * "Make private", "Host only", "Share this" for a card or a section (with its
 * cards). Private and host-only items stay in this browser's local layer and
 * never reach the room. Undo puts them back.
 */
export function layerActions(
  board: Pick<IdeaBoardApi, 'canEdit' | 'isSolo'> &
    Partial<Pick<IdeaBoardApi, 'layerOf' | 'setVisibility'>>,
  item: { notes?: string[]; sections?: string[] },
  id: string,
  notify: (message: string) => void,
): IdeaNodeAction[] {
  // Boards without a local layer (a read-only copy) offer nothing here.
  const { layerOf, setVisibility } = board;
  if (!layerOf || !setVisibility) return [];
  const current = layerOf(id);
  const what = item.sections?.length ? 'Section' : 'Card';
  const move = (to: IdeaBoardLayer, message: string) => () => {
    if (setVisibility(item, to)) notify(message);
    else notify('Not allowed on this board');
  };
  const actions: IdeaNodeAction[] = [];
  if (current !== 'shared')
    actions.push({
      id: 'layer-share',
      label: 'Share this',
      icon: EyeIcon,
      group: 'share',
      disabled: !board.canEdit,
      run: move('shared', `${what} shared — everyone on the board sees it`),
    });
  if (current !== 'private')
    actions.push({
      id: 'layer-private',
      label: 'Make private',
      icon: LockIcon,
      group: 'share',
      disabled: !board.canEdit,
      run: move('private', `${what} is private — only you see it (${chordHint('⌘Z')} to undo)`),
    });
  // Host-only only means something on a board others join.
  if (current !== 'host' && !board.isSolo)
    actions.push({
      id: 'layer-host',
      label: 'Host only',
      icon: ShieldCheckIcon,
      group: 'share',
      disabled: !board.canEdit,
      run: move('host', `${what} is host only — guests never get it`),
    });
  return actions;
}

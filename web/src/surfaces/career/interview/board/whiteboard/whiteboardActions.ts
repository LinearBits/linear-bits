import {
  CheckIcon,
  ClipboardListIcon,
  CopyIcon,
  EraserIcon,
  FileCode2Icon,
  Grid3x3Icon,
  ImageDownIcon,
  ImagePlusIcon,
  ImageIcon,
  PenLineIcon,
  StickyNoteIcon,
  TimerIcon,
  Trash2Icon,
  Undo2Icon,
  UnlinkIcon,
} from 'lucide-react';
import { copyText } from '@/platform/clipboard';
import type { IdeaNodeAction, IdeaNodeBodyProps } from '../ideaNodeTypes';
import { decodeSystemElements } from '../ideaSystemPrimitives';
import { getSystemDesignTemplate } from '../ideaSystemTemplates';
import {
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
} from '../SystemDesignStudioTools';
import {
  clearArmed,
  clearMyStrokes,
  myLastStrokeIndex,
  requestClear,
  undoMyStroke,
} from './whiteboardPrefs';
import {
  cardViewHeight,
  copyAsImageCard,
  downloadSketch,
  sketchTitle,
  underlayOf,
} from './whiteboardExport';

/** Builds node toolbar & context-menu actions for whiteboard/architecture cards. */
export function sketchActions({
  note,
  board,
  env,
  editing,
  setEditing,
}: IdeaNodeBodyProps): IdeaNodeAction[] {
  const title = sketchTitle(note);
  const count = note.strokes.length;
  const sysElementsCount = decodeSystemElements(note.meta.sysElements, cardViewHeight(note)).length;
  const empty = !count && !sysElementsCount;
  const grid = note.meta.grid !== false;
  const under = underlayOf(note.meta.under, note.meta.underAspect, board.notes);
  const armed = clearArmed(note.id, env.runtime);
  const actions: IdeaNodeAction[] = [
    {
      id: 'draw',
      label: editing ? 'Done drawing' : 'Draw',
      icon: editing ? CheckIcon : PenLineIcon,
      group: 'edit',
      primary: true,
      active: editing,
      shortcut: editing ? 'Esc' : 'Enter',
      disabled: !board.canEdit,
      run: () => setEditing(!editing),
    },
    {
      id: 'undo-stroke',
      label: 'Undo my last stroke',
      icon: Undo2Icon,
      group: 'edit',
      primary: true,
      shortcut: editing ? '⌫' : undefined,
      disabled: !board.canEdit || myLastStrokeIndex(note.id, note.strokes, env.runtime) < 0,
      run: () => {
        if (!undoMyStroke(note, board, env.runtime)) env.notify('No strokes of yours left to undo');
      },
    },
    ...(board.canEdit
      ? [
          {
            id: 'clear-mine',
            label: 'Clear my strokes',
            icon: EraserIcon,
            group: 'edit' as const,
            disabled: myLastStrokeIndex(note.id, note.strokes, env.runtime) < 0,
            run: () => {
              const removed = clearMyStrokes(note, board, env.runtime);
              env.notify(
                removed
                  ? `Cleared your ${removed} ${removed === 1 ? 'stroke' : 'strokes'} — undo brings them back`
                  : 'No strokes of yours left to clear',
              );
            },
          },
        ]
      : []),
    {
      id: 'copy-image-card',
      label: 'Copy as image card',
      icon: ImagePlusIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit || (empty && !under),
      run: () => void copyAsImageCard(note, env),
    },
    {
      id: 'grid',
      label: grid ? 'Hide dot grid' : 'Show dot grid',
      icon: Grid3x3Icon,
      group: 'edit',
      active: grid,
      disabled: !board.canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { grid: !grid });
      },
    },
    {
      id: 'clear',
      label: armed
        ? `Confirm: clear ${count} ${count === 1 ? 'stroke' : 'strokes'}`
        : 'Clear sketch',
      icon: Trash2Icon,
      group: 'edit',
      danger: true,
      disabled: !board.canEdit || empty,
      run: () => {
        if (requestClear(note, board, env.runtime) === 'armed') {
          env.notify(
            `Choose “Clear sketch” again to erase ${count} ${count === 1 ? 'stroke' : 'strokes'}`,
          );
        } else {
          env.notify('Sketch cleared — undo brings it back');
        }
      },
    },
    {
      id: 'download-png',
      label: 'Download PNG',
      icon: ImageDownIcon,
      group: 'share',
      disabled: empty && !under,
      run: () => void downloadSketch(note, env, 'png'),
    },
    {
      id: 'download-svg',
      label: 'Download SVG',
      icon: FileCode2Icon,
      group: 'share',
      disabled: empty && !under,
      run: () => void downloadSketch(note, env, 'svg'),
    },
    {
      id: 'copy-mermaid',
      label: 'Copy Mermaid Flowchart',
      icon: FileCode2Icon,
      group: 'share',
      disabled: !sysElementsCount,
      run: () => {
        const elems = decodeSystemElements(note.meta.sysElements, cardViewHeight(note));
        const mermaid = exportSystemArchitectureMermaid(elems, title, note.strokes);
        void copyText(mermaid).then((ok) =>
          env.notify(
            ok
              ? 'Copied Mermaid architecture flowchart to clipboard'
              : 'Could not copy the flowchart — the clipboard is blocked here',
          ),
        );
      },
    },
    {
      id: 'copy-rfc-markdown',
      label: 'Copy Staff+ RFC Markdown',
      icon: CopyIcon,
      group: 'share',
      disabled: !sysElementsCount,
      run: () => {
        const elems = decodeSystemElements(note.meta.sysElements, cardViewHeight(note));
        const rfc = exportSystemArchitectureMarkdown(
          elems,
          board.isGuest ? undefined : getSystemDesignTemplate(title.toLowerCase()),
          undefined,
          note.strokes,
        );
        void copyText(rfc).then((ok) =>
          env.notify(
            ok
              ? 'Copied Staff+ Architecture RFC Markdown to clipboard'
              : 'Could not copy the RFC — the clipboard is blocked here',
          ),
        );
      },
    },
    {
      id: 'timebox',
      label: 'Timebox sketching 5 min',
      icon: TimerIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'timebox', name: `Sketch: ${title}`, minutes: 5, start: true }] },
          `Timer running: 5 min on “${title}”`,
        ),
    },
    {
      id: 'agenda',
      label: 'Walk through it (agenda)',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [{ type: 'note', list: 'agenda', text: `Walk through the sketch: ${title}` }],
          },
          'Added to the session agenda',
        ),
    },
    {
      id: 'retro',
      label: 'Share to retro',
      icon: StickyNoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'retro-card',
                text: `Sketch: ${title}${count ? ` (${count} ${count === 1 ? 'stroke' : 'strokes'})` : ''}`,
              },
            ],
          },
          'Added to the retro board',
        ),
    },
  ];
  if (under) {
    actions.push(
      {
        id: 'show-image',
        label: 'Go to the annotated image',
        icon: ImageIcon,
        group: 'app',
        run: () => {
          env.select(under.id);
          env.reveal(under.id);
        },
      },
      {
        id: 'detach-image',
        label: 'Detach from the image',
        icon: UnlinkIcon,
        group: 'edit',
        disabled: !board.canEdit,
        run: () => {
          board.checkpoint();
          board.setNoteMeta(note.id, { under: null, underAspect: null });
        },
      },
    );
  }
  return actions;
}

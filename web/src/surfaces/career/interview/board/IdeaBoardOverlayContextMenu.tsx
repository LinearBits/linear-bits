import type { MutableRefObject } from 'react';
import { IdeaBoardContextMenu, type IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { IdeaClipboard } from './ideaBoardClipboard';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import { defaultNoteSize, type Selection } from './ideaBoardSurfaceModel';
import { layerActions } from './ideaLayerActions';
import { recordCatalogUse } from './ideaNodeCatalog';
import { allNodeActions } from './ideaNodeCommonActions';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import type { IdeaLayoutDirection } from '@/lib/canvas/ideaBoardLayout';

type Placement = ReturnType<typeof useIdeaBoardPlacement>;

export function IdeaBoardOverlayContextMenu({
  menu,
  board,
  pendingSource,
  isProblemCanvas,
  clipboardRef,
  setMenu,
  setSelectedId,
  setRenamingId,
  selectNotes,
  selectLink,
  openLibrary,
  openSettings,
  connect,
  revealTarget,
  addNote,
  addCatalogItem,
  addAnimationCard,
  duplicateNote,
  pasteClip,
  nodeBodyProps,
  autoLayout,
  spreadOverlaps,
  selectAll,
  removeEmptySections,
  clearBoard,
  notify,
}: {
  menu: { position: Point; target: IdeaMenuTarget };
  board: IdeaBoardApi;
  pendingSource: string | null;
  isProblemCanvas: boolean;
  clipboardRef: MutableRefObject<IdeaClipboard | null>;
  setMenu: (next: null) => void;
  setSelectedId: (next: Selection | null) => void;
  setRenamingId: (id: string | null) => void;
  selectNotes: (ids: string[]) => void;
  selectLink: (id: string) => void;
  openLibrary: (tab: IdeaLibraryTab) => void;
  openSettings: (tab?: BoardSettingsTab) => void;
  connect: (id: string) => void;
  revealTarget: (target: IdeaMenuTarget) => void;
  addNote: Placement['addNote'];
  addCatalogItem: Placement['addCatalogItem'];
  addAnimationCard: Placement['addAnimationCard'];
  duplicateNote: Placement['duplicateNote'];
  pasteClip: Placement['pasteClip'];
  nodeBodyProps: (note: IdeaNote) => IdeaNodeBodyProps;
  autoLayout: (direction: IdeaLayoutDirection) => Promise<void>;
  spreadOverlaps: () => void;
  selectAll: () => void;
  removeEmptySections: () => void;
  clearBoard: () => void;
  notify: (message: string) => void;
}) {
  return (
    <IdeaBoardContextMenu
      x={menu.position.x}
      y={menu.position.y}
      target={menu.target}
      board={board}
      pendingSource={pendingSource}
      onClose={() => setMenu(null)}
      onAddNote={(preset, point) => {
        const size = defaultNoteSize(preset.kind);
        addNote(undefined, preset, {
          x: point.x - Math.min(size.width / 2, 40),
          y: point.y - 24,
        });
      }}
      onAddCatalog={(item, point) => {
        recordCatalogUse(item.id);
        addCatalogItem(item, point);
      }}
      onAddAnimation={(point) => addAnimationCard({ x: point.x - 40, y: point.y - 24 })}
      onAddNoteToSection={(section: IdeaSection) => addNote(section)}
      onOpenLibrary={openLibrary}
      onConnect={connect}
      onReveal={revealTarget}
      onEditLink={selectLink}
      onOpenSettings={(section) => {
        if (section) {
          setSelectedId({ id: section.id, kind: 'section' });
          openSettings('section');
        } else openSettings('canvas');
      }}
      nodeActions={(note) =>
        allNodeActions(nodeBodyProps(note), {
          rename: () => {
            selectNotes([note.id]);
            setRenamingId(note.id);
          },
          duplicate: duplicateNote,
        })
      }
      sectionActions={(section) =>
        layerActions(board, { sections: [section.id] }, section.id, notify)
      }
      arrange={{
        autoLayout: (direction) => void autoLayout(direction),
        spread: spreadOverlaps,
        selectAll,
        paste: clipboardRef.current
          ? (point) => pasteClip(clipboardRef.current!, point)
          : undefined,
        removeEmptySections,
        clear: isProblemCanvas ? undefined : clearBoard,
      }}
    />
  );
}

/**
 * The "Open in editor" dialog for a board card. Doc cards keep the block
 * editor; every other text card edits its Draft document in the full editor.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StickyNoteIcon } from 'lucide-react';
import { draftRawFromPlainText, isDraftRawEmpty } from '@/components/shared/draftRaw';
import { ConsoleDialog } from '../console/overlays';
import type { IdeaNote } from './ideaBoardDocument';
import { RICH_FULL_NOTICE, richTooLong } from './IdeaRichInlineEditor';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const PAGE_FULL_NOTICE =
  'This page is full: link big files instead of embedding them. Changes past the limit are not saved.';

const BlockNotesEditor = lazy(() =>
  Promise.all([
    import('@linearbits/block-editor'),
    import('@/surfaces/learning/article-studio/articleBlockPlugins'),
  ]).then(([module, plugins]) => {
    plugins.registerArticleBlocks();
    return { default: module.BlockNotesEditor };
  }),
);
const DraftNotesEditor = lazy(() =>
  import('@/components/shared/TiptapRichNotesEditor').then((module) => ({
    default: module.TiptapRichNotesEditor,
  })),
);

interface RichNoteDialogBaseProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  readOnly?: boolean;
}

/** A board card: the engine follows its kind and writes go to the board. */
interface RichNoteDialogCardProps extends RichNoteDialogBaseProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  value?: undefined;
  onChange?: undefined;
}

/** A free-standing block document (session notes, scratch notes). */
interface RichNoteDialogBlocksProps extends RichNoteDialogBaseProps {
  note?: undefined;
  board?: undefined;
  value: string;
  onChange: (json: string, baseJson?: string) => void;
}

export type RichNoteDialogProps = RichNoteDialogCardProps | RichNoteDialogBlocksProps;

export function RichNoteDialog(props: RichNoteDialogProps) {
  const { open, onClose, title, description, readOnly = false } = props;
  // One undo step per editing session, as the inline editor does.
  const checkpoint = useRef(props.board?.checkpoint);
  checkpoint.current = props.board?.checkpoint;
  useEffect(() => {
    if (open && !readOnly) checkpoint.current?.();
  }, [open, readOnly]);
  const rich = props.note?.rich ?? '';
  const plain = props.note?.body ?? '';
  // A plain card's Draft seed gets fresh block keys each time it is built; a new
  // value every render would reset the editor (and its caret) on every board render.
  const draftValue = useMemo(() => rich || draftRawFromPlainText(plain), [rich, plain]);
  // Why the last change was refused (past the card's or the board's limit), if it was.
  const [full, setFull] = useState<string | null>(null);
  let editor: ReactNode;
  if (props.note) {
    const { note, board } = props;
    editor =
      note.kind === 'doc' ? (
        <BlockNotesEditor
          value={note.blocksJson}
          onChange={(json, baseJson) => {
            // The document refuses a page past its cap, or a board past what the
            // room keeps; refusing here shows the saved page again.
            const fits = !board.pageFits || board.pageFits(note.id, json, baseJson);
            setFull(fits ? null : PAGE_FULL_NOTICE);
            if (!fits) return false;
            board.updateNoteBlocks(note.id, json, baseJson);
            return undefined;
          }}
          readOnly={readOnly}
        />
      ) : (
        <DraftNotesEditor
          value={draftValue}
          onChange={(raw) => {
            // The document would cut an oversized Draft document mid-JSON and lose it.
            const tooLong = richTooLong(raw);
            setFull(tooLong ? `${RICH_FULL_NOTICE}. Changes past the limit are not saved.` : null);
            if (tooLong) return;
            board.updateNoteRich(note.id, raw);
            // The document keeps `body` when the rich text empties; mirror the blank.
            if (isDraftRawEmpty(raw) && note.body) board.updateNote(note.id, { body: '' });
          }}
          readOnly={readOnly}
        />
      );
  } else {
    editor = <BlockNotesEditor value={props.value} onChange={props.onChange} readOnly={readOnly} />;
  }
  return (
    <ConsoleDialog
      open={open}
      onClose={onClose}
      icon={StickyNoteIcon}
      title={title}
      description={description}
      width="max-w-4xl"
    >
      <div className="h-[min(62vh,560px)] min-h-[min(62vh,560px)] rounded-lg border border-border bg-panel">
        <Suspense
          fallback={<div className="p-4 text-sm text-muted-foreground">Opening editor…</div>}
        >
          {editor}
        </Suspense>
      </div>
      {full ? (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {full}
        </p>
      ) : null}
    </ConsoleDialog>
  );
}

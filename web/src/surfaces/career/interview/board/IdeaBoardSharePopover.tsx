/**
 * Share and import a whole board (Strudel Flow's URL state): copy a link that
 * carries the board in its hash, copy it as Markdown, or round-trip a JSON
 * file. A link or file is a copy, never live access to this room.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  Link2Icon,
  UploadIcon,
  type LucideIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import { downloadText } from '../toolkit/shared';
import { BoardChromePopover, type ChromePlacement } from './IdeaBoardInfoPopover';
import { hasBoardEditAccess, NEEDS_EDIT_ACCESS, type AppliedBlueprint } from './ideaBoardPresets';
import {
  MAX_JSON_FILE_CHARS,
  SHARE_LINK_LIMIT,
  applySharedBoard,
  boardMarkdown,
  encodeBoardShare,
  exportBoardJson,
  parseBoardJson,
  shareUrlFor,
} from './ideaBoardShare';
import { cardSummary } from './ideaNodeKinds';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { IdeaBoardLiveSharePanel } from './IdeaBoardLiveSharePanel';
import { sharedOnly } from './boardSharePolicy';
import './idea-board-chrome.css';
import './idea-board-share.css';

type Status = { tone: 'good' | 'bad'; text: string } | null;

function fileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ideas-board'
  );
}

const kilobytes = (chars: number) => `${Math.max(1, Math.round(chars / 1024))} KB`;

export interface IdeaBoardSharePopoverProps {
  open: boolean;
  onClose: () => void;
  board: IdeaBoardApi;
  /** After an import: the new card and section ids (select or reveal them). */
  onImported?: ((applied: AppliedBlueprint) => void) | undefined;
  /** Board name for the Markdown heading and file names. */
  title?: string | undefined;
  /** Where imported boards land (board coordinates; usually the viewport centre). */
  getAnchor?: (() => { x: number; y: number }) | undefined;
  anchorRef?: RefObject<HTMLElement | null> | undefined;
  placement?: ChromePlacement | undefined;
}

export function IdeaBoardSharePopover({
  open,
  onClose,
  board,
  onImported,
  title = '',
  getAnchor,
  anchorRef,
  placement,
}: IdeaBoardSharePopoverProps) {
  const runtime = useAppRuntime();
  const [status, setStatus] = useState<Status>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Links and files carry the shared board only: private and host-only cards stay here.
  const content = board.exportable ?? sharedOnly(board);
  const empty = !content.notes.length && !content.sections.length;
  const canImport = hasBoardEditAccess(board);

  useEffect(() => {
    if (open) return;
    setStatus(null);
    setLink('');
  }, [open]);

  const copyLink = async () => {
    setBusy(true);
    try {
      const url = shareUrlFor(await encodeBoardShare(content, { title }));
      if (url.length > SHARE_LINK_LIMIT) {
        setLink('');
        setStatus({
          tone: 'bad',
          text: `Too big for a link (${kilobytes(url.length)}). Download the JSON file instead.`,
        });
        return;
      }
      setLink(url);
      const copied = await copyTextToClipboard(url);
      setStatus(
        copied
          ? { tone: 'good', text: `Link copied · ${kilobytes(url.length)}` }
          : { tone: 'bad', text: 'Could not copy. Select the link below and copy it.' },
      );
    } catch {
      setStatus({ tone: 'bad', text: 'Could not build a link. Download the JSON file instead.' });
    } finally {
      setBusy(false);
    }
  };

  const copyMarkdown = async () => {
    const copied = await copyTextToClipboard(
      boardMarkdown(content, {
        title,
        summarize: (note) => cardSummary(note, runtime),
        pages: board.pages,
      }),
    );
    setStatus(
      copied
        ? { tone: 'good', text: 'Markdown copied' }
        : { tone: 'bad', text: 'Could not copy Markdown.' },
    );
  };

  const downloadJson = () => {
    downloadText(
      `${fileSlug(title)}.json`,
      exportBoardJson(content, { title }),
      'application/json',
    );
    setStatus({ tone: 'good', text: 'JSON file downloaded' });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (!canImport) {
      setStatus({ tone: 'bad', text: `${NEEDS_EDIT_ACCESS} to import a board.` });
      return;
    }
    if (file.size > MAX_JSON_FILE_CHARS) {
      setStatus({ tone: 'bad', text: 'That file is too large to import.' });
      return;
    }
    const shared = parseBoardJson(await file.text().catch(() => ''));
    if (!shared) {
      setStatus({ tone: 'bad', text: 'That file is not an Ideas board export.' });
      return;
    }
    const applied = applySharedBoard(board, shared, getAnchor?.() ?? { x: 0, y: 0 });
    if (applied.refused) {
      setStatus({ tone: 'bad', text: `${applied.refused}.` });
      return;
    }
    if (!applied.noteIds.length && !applied.sectionIds.length) {
      setStatus({ tone: 'bad', text: 'Nothing was imported: the board refused every card.' });
      return;
    }
    const imported = `Imported ${applied.noteIds.length} ${applied.noteIds.length === 1 ? 'card' : 'cards'}${
      applied.sectionIds.length
        ? ` and ${applied.sectionIds.length} ${applied.sectionIds.length === 1 ? 'section' : 'sections'}`
        : ''
    }`;
    setStatus(
      applied.shortfall
        ? { tone: 'bad', text: `${imported}; ${applied.shortfall}.` }
        : { tone: 'good', text: imported },
    );
    onImported?.(applied);
  };

  const actions: {
    id: string;
    label: string;
    hint: string;
    icon: LucideIcon;
    disabled: boolean;
    run: () => void;
  }[] = [
    {
      id: 'link',
      label: 'Copy share link',
      hint: 'Anyone with it gets a copy, not live access',
      icon: Link2Icon,
      disabled: empty || busy,
      run: () => void copyLink(),
    },
    {
      id: 'markdown',
      label: 'Copy as Markdown',
      hint: 'Sections as checklists, then connections',
      icon: FileTextIcon,
      disabled: empty,
      run: () => void copyMarkdown(),
    },
    {
      id: 'json',
      label: 'Download JSON',
      hint: 'Full copy, images included',
      icon: DownloadIcon,
      disabled: empty,
      run: downloadJson,
    },
    {
      id: 'import',
      label: 'Import JSON…',
      hint: canImport ? 'Adds the cards to this board' : NEEDS_EDIT_ACCESS,
      icon: UploadIcon,
      disabled: !canImport,
      run: () => fileRef.current?.click(),
    },
  ];

  return (
    <BoardChromePopover
      open={open}
      onClose={onClose}
      label="Share board"
      anchorRef={anchorRef}
      placement={placement}
      className="idea-chrome-share"
    >
      <IdeaBoardLiveSharePanel board={board} />
      <div className="idea-chrome-actions">
        {actions.map(({ id, label, hint, icon: Icon, disabled, run }) => (
          <button
            tabIndex={disabled ? -1 : 0}
            key={id}
            type="button"
            className="idea-chrome-action"
            disabled={disabled}
            onClick={run}
          >
            <Icon size={15} aria-hidden />
            <span>
              <span>{label}</span>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-label="Board JSON file"
        onChange={(event) => {
          const input = event.currentTarget;
          void importFile(input.files?.[0]).finally(() => {
            input.value = '';
          });
        }}
      />
      {link ? (
        <label className="idea-chrome-share__link">
          <span className="sr-only">Share link</span>
          <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
        </label>
      ) : null}
      <p className="idea-chrome-status" role="status" data-tone={status?.tone} aria-live="polite">
        {status ? (
          <>
            {status.tone === 'good' ? <CheckIcon size={13} aria-hidden /> : null}
            {status.text}
          </>
        ) : empty ? (
          'Add something to the board to share it.'
        ) : content.notes.length < (board.allNotes ?? board.notes).length ? (
          'Links and files leave out private and host-only cards.'
        ) : (
          'Links leave out uploaded images; the JSON file keeps them.'
        )}
      </p>
    </BoardChromePopover>
  );
}

/**
 * Document node kind — a block-editor page pinned to the board. At rest the
 * body is a static, readable rendering of `note.blocksJson` (headings, lists,
 * checklists, quotes, code, images), so pressing anywhere drags the card;
 * double-click / Enter mounts the lazy block editor inside the card. The
 * dialog (`env.openEditor`) is the full-size editor. A doc card never uses
 * `note.rich`; `note.body` is the plain mirror the document keeps for search.
 * `meta.page` = 'wide' lets the page use the card's full width (default: a
 * readable column on big cards).
 */
import { chordHint } from '@/lib/utils/keyboard';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import {
  BookOpenIcon,
  CheckIcon,
  ClipboardCopyIcon,
  FileDownIcon,
  FileTextIcon,
  Maximize2Icon,
  ScissorsIcon,
  SquarePenIcon,
} from 'lucide-react';
import type { Block } from '@linearbits/block-editor/types';
import { copyTextToClipboard } from '../interviewControls';
import { IDEA_PAGE_LIMIT, type IdeaNote, type IdeaNotePreset } from './ideaBoardDocument';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import { boardFileName, downloadBoardFile } from './ideaBoardImage';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { dropTypedStart, typedStartFor } from './ideaTypedStart';
import { SettingsRow, SettingsSegmented } from './IdeaSettingsControls';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  docBlockProp,
  docBlocks,
  docChecklist,
  docIsEmpty,
  docMarkdown,
  docMarkdownFile,
  docSections,
  docSource,
  docSummary,
  docWordCount,
  sanitizeInline,
} from './ideaDocModel';
import { DocPreview } from './IdeaDocPreview';
import './idea-node-doc.css';

export {
  docBlocks,
  docChecklist,
  docMarkdown,
  docMarkdownFile,
  docSections,
  docWordCount,
  sanitizeInline,
};

const BlockNotesEditor = lazy(() =>
  Promise.all([
    import('@linearbits/block-editor'),
    import('@/surfaces/learning/article-studio/articleBlockPlugins'),
  ]).then(([m, plugins]) => {
    plugins.registerArticleBlocks();
    return { default: m.BlockNotesEditor };
  }),
);

const prop = docBlockProp;

type DocPageWidth = 'normal' | 'wide';

function docPageWidth(note: Pick<IdeaNote, 'meta'>): DocPageWidth {
  return note.meta.page === 'wide' ? 'wide' : 'normal';
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

function DocEditor({
  note,
  board,
  env,
  setEditing,
  blocks,
}: IdeaNodeBodyProps & { blocks: Block[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const readOnly = !board.canEdit;
  // A plain body becomes paragraphs with fresh ids: rebuilt on every board
  // render (presence, zoom), the editor remounted the block being typed in.
  const { blocksJson, body } = note;
  const source = useMemo(() => docSource({ blocksJson, body }), [blocksJson, body]);

  const runtime = useAppRuntime();
  useEffect(() => {
    if (readOnly) {
      dropTypedStart(note.id, runtime);
      return;
    }
    board.checkpoint();
    const typed = typedStartFor(note.id, runtime);
    if (typed) {
      const escaped = typed.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const next: Block[] = blocks.length
        ? [
            ...blocks.slice(0, -1),
            {
              ...blocks[blocks.length - 1]!,
              content: `${blocks[blocks.length - 1]!.content}${escaped}`,
            },
          ]
        : [{ id: `${note.id}-0`, type: 'paragraph', content: escaped, props: {} }];
      board.updateNoteBlocks(note.id, JSON.stringify(next), note.blocksJson || undefined);
      env.reportActivity?.('board', note.id);
    }
    // Mount only: one undo step per editing session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The editor arrives lazily; the caret goes to the end of its last block as
  // soon as it renders, so typing never falls through to the board's keys.
  useEffect(() => {
    if (readOnly) return;
    const root = rootRef.current;
    if (!root) return;
    let done = false;
    const focusLast = () => {
      if (done) return false;
      const fields = root.querySelectorAll<HTMLElement>('[contenteditable="true"]');
      const last = fields[fields.length - 1];
      if (!last) return false;
      done = true;
      last.focus({ preventScroll: true });
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(last);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      return true;
    };
    if (focusLast()) return;
    const observer = new MutationObserver(() => {
      if (focusLast()) observer.disconnect();
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [readOnly]);

  const finish = (refocusCard: boolean) => {
    if (finished.current) return;
    finished.current = true;
    setEditing(false);
    if (refocusCard) focusCard(rootRef.current);
  };

  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key === 'Enter')) {
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    }
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (blurLeavesCard(event)) finish(false);
  };

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey) return;
    const scroller = event.currentTarget;
    if (scroller.scrollHeight > scroller.clientHeight + 1) event.stopPropagation();
  };

  const fallback = (
    <DocPreview note={note} blocks={blocks} canEdit={false} onToggle={() => undefined} />
  );
  return (
    <div
      ref={rootRef}
      className="idea-doc__editor"
      data-readonly={readOnly || undefined}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDownCapture={onKeyDownCapture}
      // Typing must not reach the board's own shortcuts.
      onKeyDown={(event) => event.stopPropagation()}
      onBlur={onBlur}
      onWheel={onWheel}
    >
      <Suspense fallback={fallback}>
        <BlockNotesEditor
          value={source}
          readOnly={readOnly}
          compact
          onChange={(json, baseJson) => {
            if (readOnly) return undefined;
            // The document refuses an edit that grows a page past its cap, or the
            // board past what the room keeps; refusing here shows the saved page
            // again. Shrinking a page (a deletion) always saves.
            const grows = json.length > Math.max(baseJson?.length ?? 0, note.blocksJson.length);
            if (grows && json.length > IDEA_PAGE_LIMIT) {
              env.notify('This page is full — link big files instead of embedding them');
              return false;
            }
            // The write measures the board itself: checking first encoded it twice.
            if (board.updateNoteBlocks(note.id, json, baseJson) === false) {
              env.notify('This board is full — link big files instead of embedding them');
              return false;
            }
            env.reportActivity?.('board', note.id);
            return undefined;
          }}
        />
      </Suspense>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------

export function IdeaDocCardBody(props: IdeaNodeBodyProps) {
  const { note, board, env, editing } = props;
  const { blocksJson, body } = note;
  const blocks = useMemo(() => docBlocks({ blocksJson, body }), [blocksJson, body]);

  // Stable, so the memoised page skips selection, zoom and edit-rights renders.
  const latest = useRef({ note, board, env, blocks });
  latest.current = { note, board, env, blocks };
  const toggle = useCallback((block: Block) => {
    const { note: current, board: api, env: services, blocks: page } = latest.current;
    if (!api.canEdit) return;
    // The editor mirrors `props.checked` to a top-level `checked`; keep both in step.
    const next = page.map((entry) => {
      if (entry.id !== block.id) return entry;
      const checked = prop(entry, 'checked') !== true;
      return { ...entry, checked, props: { ...entry.props, checked } };
    });
    api.checkpoint();
    api.updateNoteBlocks(current.id, JSON.stringify(next), JSON.stringify(page));
    services.reportActivity?.('board', current.id);
  }, []);

  return (
    <div
      className="idea-doc"
      data-editing={editing || undefined}
      data-page={docPageWidth(note) === 'wide' ? 'wide' : undefined}
    >
      {editing ? (
        <DocEditor {...props} blocks={blocks} />
      ) : (
        <DocPreview note={note} blocks={blocks} canEdit={board.canEdit} onToggle={toggle} />
      )}
    </div>
  );
}

function DocBadge({ note, board, editing, setEditing }: IdeaNodeBodyProps) {
  const { blocksJson, body } = note;
  const { checks, words } = useMemo(() => {
    const blocks = docBlocks({ blocksJson, body });
    return { checks: docChecklist(blocks), words: docWordCount(blocks) };
  }, [blocksJson, body]);
  const stat =
    checks.total > 0 ? (
      <span
        className="idea-node__chip idea-doc-badge"
        title={`${checks.done} of ${checks.total} checked`}
      >
        {checks.done}/{checks.total}
      </span>
    ) : words > 0 ? (
      <span
        className="idea-node__chip idea-doc-badge"
        title={`${words} ${words === 1 ? 'word' : 'words'}`}
      >
        {words} {words === 1 ? 'word' : 'words'}
      </span>
    ) : null;
  if (editing && board.canEdit) {
    return (
      <>
        {stat}
        <button
          tabIndex={0}
          type="button"
          className="idea-doc__done nodrag"
          aria-label={`Done editing ${note.title || 'Untitled'}`}
          title={`Done (Esc · ${chordHint('⌘⏎')})`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            setEditing(false);
            focusCard(event.currentTarget);
          }}
        >
          <CheckIcon size={10} strokeWidth={2.6} aria-hidden />
          <span>Done</span>
        </button>
      </>
    );
  }
  return stat;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function docActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, editing, setEditing } = props;
  const canEdit = board.canEdit;
  const blocks = docBlocks(note);
  const sections = docSections(blocks);
  return [
    {
      id: 'edit-page',
      label: canEdit ? 'Edit page' : 'Read page',
      icon: canEdit ? SquarePenIcon : BookOpenIcon,
      group: 'edit',
      primary: true,
      active: editing && canEdit,
      shortcut: 'Enter',
      // A viewer reads in the full-size reader, as double-click / Enter does.
      run: () => (canEdit ? setEditing(!editing) : env.openEditor(note.id)),
    },
    ...(canEdit
      ? [
          {
            id: 'open-editor',
            label: 'Open full editor',
            icon: Maximize2Icon,
            group: 'edit' as const,
            primary: true,
            run: () => env.openEditor(note.id),
          },
        ]
      : []),
    {
      id: 'download-md',
      label: 'Download as Markdown',
      icon: FileDownIcon,
      group: 'share',
      disabled: docIsEmpty(blocks),
      run: () => {
        const name = boardFileName(note.title.trim(), 'md', 'document');
        downloadBoardFile(
          new Blob([docMarkdownFile(note)], { type: 'text/markdown;charset=utf-8' }),
          name,
        );
        env.notify(`Downloaded ${name}`);
      },
    },
    {
      // The page itself (title as its heading), as the download writes it.
      id: 'copy-page-md',
      label: 'Copy page as Markdown',
      icon: ClipboardCopyIcon,
      group: 'share',
      disabled: docIsEmpty(blocks),
      run: () =>
        void copyTextToClipboard(docMarkdownFile(note)).then((ok) =>
          env.notify(ok ? 'Page copied as Markdown' : 'Could not reach the clipboard'),
        ),
    },
    {
      id: 'split-headings',
      label: 'Split sections into cards',
      icon: ScissorsIcon,
      group: 'create',
      disabled: !canEdit || sections.length === 0,
      run: () => {
        const presets: { preset: IdeaNotePreset; label?: string }[] = sections.map((section) => ({
          preset: { kind: 'idea', title: section.title, body: section.body.slice(0, 4000) },
        }));
        const ids = env.addLinkedMany(note.id, presets, 'right');
        env.notify(
          ids.length
            ? `Split into ${ids.length} ${ids.length === 1 ? 'card' : 'cards'}`
            : 'Could not add cards',
        );
      },
    },
  ];
}

const PAGE_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
] as const;

function DocSettings({ note, board }: IdeaNodeBodyProps) {
  return (
    <SettingsRow label="Page width" hint="Normal keeps a readable column on big cards">
      <SettingsSegmented<DocPageWidth>
        label="Page width"
        value={docPageWidth(note)}
        options={PAGE_OPTIONS}
        disabled={!board.canEdit}
        onChange={(width) => {
          board.checkpoint();
          board.setNoteMeta(note.id, { page: width === 'wide' ? 'wide' : null });
        }}
      />
    </SettingsRow>
  );
}

export const DOC_NODE: IdeaNodeKindModule = {
  kind: 'doc',
  label: 'Document',
  icon: FileTextIcon,
  size: { width: 310, height: 230 },
  minSize: { width: 220, height: 140 },
  Body: IdeaDocCardBody,
  Badge: DocBadge,
  Settings: DocSettings,
  actions: docActions,
  edit: 'inline',
  reader: true,
  summary: docSummary,
};

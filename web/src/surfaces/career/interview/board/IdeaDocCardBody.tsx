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
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type WheelEvent,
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
import { INLINE_TAGS as EDITOR_INLINE_TAGS } from '@linearbits/block-editor/inlineTags';
import { blocksFromJson, blocksJsonFromPlain } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { copyTextToClipboard } from '../interviewControls';
import { IDEA_PAGE_LIMIT, type IdeaNote, type IdeaNotePreset } from './ideaBoardDocument';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import { boardFileName, downloadBoardFile } from './ideaBoardImage';
import { escapeAttr } from './ideaHtmlEscape';
import { dropTypedStart, typedStartFor } from './ideaTypedStart';
import { SettingsRow, SettingsSegmented } from './IdeaSettingsControls';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SimulatorUnitView } from '@/surfaces/learning/article-studio/SimulatorUnitView';
import './idea-node-doc.css';

const BlockNotesEditor = lazy(() =>
  Promise.all([
    import('@linearbits/block-editor'),
    import('@/surfaces/learning/article-studio/articleBlockPlugins'),
  ]).then(([m, plugins]) => {
    plugins.registerArticleBlocks();
    return { default: m.BlockNotesEditor };
  }),
);

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

const HEADING_LEVEL: Record<string, 1 | 2 | 3> = {
  'heading-1': 1,
  'heading-2': 2,
  'heading-3': 3,
};
const LIST_TYPES = new Set(['bullet-list', 'numbered-list', 'check-list', 'toggle']);

/** Own keys only: a peer-written type like `constructor` is a paragraph, not a heading. */
function headingLevel(type: string): 1 | 2 | 3 | undefined {
  return hasOwn(HEADING_LEVEL, type) ? HEADING_LEVEL[type] : undefined;
}

// The editor's own list, so a mark it saves (`<strike>`, `<del>`, `<ins>`) shows here too;
// a `<p>` inside the card's own line would split it.
const INLINE_TAGS = new Set(EDITOR_INLINE_TAGS.filter((tag) => tag !== 'p'));
const TAG_RE =
  /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/y;
const HREF_RE = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

function safeHref(value: string): string {
  const href = decodeEntities(value).trim();
  const control = Array.from(href).some((ch) => ch.charCodeAt(0) < 32);
  if (control || !/^(https?:\/\/|mailto:|\/|#)/i.test(href)) return '';
  if (!/^[/#]/.test(href)) return href;
  // `//host` and `/\host` look relative but leave the site: a relative link stays on it.
  try {
    return new URL(href, window.location.origin).origin === window.location.origin ? href : '';
  } catch {
    return '';
  }
}

/**
 * Inline-marks-only sanitiser for block content (strings a peer could have
 * written straight into the shared document). Every tag in the output is
 * rebuilt from a whitelist with no attributes but a vetted `href`; every `<`
 * that is not such a tag is escaped, so nothing else can form markup.
 */
export function sanitizeInline(html: string): string {
  let out = '';
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    TAG_RE.lastIndex = lt;
    const match = TAG_RE.exec(html);
    if (!match) {
      out += '&lt;';
      i = lt + 1;
      continue;
    }
    i = lt + match[0].length;
    const closing = match[1] === '/';
    const name = match[2]!.toLowerCase();
    if (!INLINE_TAGS.has(name)) continue;
    if (name === 'br') {
      if (!closing) out += '<br>';
    } else if (closing) out += `</${name}>`;
    else if (name === 'a') {
      const found = HREF_RE.exec(match[3] ?? '');
      const href = safeHref(found?.[1] ?? found?.[2] ?? found?.[3] ?? '');
      out += href
        ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">`
        : '<a>';
    } else out += `<${name}>`;
  }
  return out;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** The plain words of a block's content (editor content is an HTML string). */
function blockText(content: string | undefined): string {
  return decodeEntities(
    (content || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function prop(block: Block, key: string): unknown {
  return (
    block.props?.[key] ?? (block as { meta?: Record<string, unknown> | undefined }).meta?.[key]
  );
}

function stringProp(block: Block, key: string): string {
  const value = prop(block, key);
  return typeof value === 'string' ? value : '';
}

/** The page's blocks; a card turned into a document without a page yet reads its plain body. */
export function docBlocks(note: Pick<IdeaNote, 'blocksJson' | 'body'>): Block[] {
  const json = note.blocksJson.trim()
    ? note.blocksJson
    : note.body
      ? blocksJsonFromPlain(note.body)
      : '';
  if (!json) return [];
  return blocksFromJson(json).filter((block) => block && typeof block.type === 'string');
}

/** What the inline editor starts from (the page, or the plain body as paragraphs). */
function docSource(note: Pick<IdeaNote, 'blocksJson' | 'body'>): string {
  if (note.blocksJson.trim()) return note.blocksJson;
  return note.body ? blocksJsonFromPlain(note.body) : '';
}

function isBlankBlock(block: Block): boolean {
  if (block.type === 'divider' || block.type === 'article-simulator') return false;
  if (block.type === 'image') return !imageSrc(block);
  return blockText(block.content).length === 0;
}

function docIsEmpty(blocks: Block[]): boolean {
  return blocks.every(isBlankBlock);
}

export function docWordCount(blocks: Block[]): number {
  let words = 0;
  for (const block of blocks) {
    if (block.type === 'code') continue;
    const text = blockText(block.content);
    if (text) words += text.split(/\s+/).length;
  }
  return words;
}

export function docChecklist(blocks: Block[]): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const block of blocks) {
    if (block.type !== 'check-list') continue;
    total++;
    if (prop(block, 'checked') === true) done++;
  }
  return { done, total };
}

function imageSrc(block: Block): string {
  const raw = stringProp(block, 'url') || stringProp(block, 'src') || (block.content || '').trim();
  return /^(?:https?:\/\/|data:image\/(?:png|jpe?g|webp|gif|avif|bmp)[;,])/i.test(raw) ? raw : '';
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

function inlineMarkdown(html: string): string {
  const inline = sanitizeInline(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<s>([\s\S]*?)<\/s>/gi, '~~$1~~')
    .replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]*>/g, '');
  return decodeEntities(inline).trim();
}

/** The page as Markdown: headings, lists, task items, fences, quotes and rules. */
export function docMarkdown(blocks: Block[]): string {
  const out: string[] = [];
  let numbered = 0;
  for (const block of blocks) {
    if (block.type !== 'numbered-list') numbered = 0;
    const text = inlineMarkdown(block.content || '');
    switch (block.type) {
      case 'heading-1':
      case 'heading-2':
      case 'heading-3':
        out.push(`${'#'.repeat(headingLevel(block.type) ?? 1)} ${text}`);
        break;
      case 'bullet-list':
      case 'toggle':
        out.push(`- ${text}`);
        break;
      case 'numbered-list':
        numbered++;
        out.push(`${numbered}. ${text}`);
        break;
      case 'check-list':
        out.push(`- [${prop(block, 'checked') === true ? 'x' : ' '}] ${text}`);
        break;
      case 'code': {
        const code = decodeEntities(block.content || '').replace(/\s+$/, '');
        const fence = code.includes('```') ? '~~~' : '```';
        out.push([`${fence}${stringProp(block, 'language')}`, code, fence].join('\n'));
        break;
      }
      case 'quote':
        out.push(
          text
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n'),
        );
        break;
      case 'callout':
        out.push(`> ${text}`);
        break;
      case 'divider':
        out.push('---');
        break;
      case 'image': {
        const src = imageSrc(block);
        if (src) out.push(`![${stringProp(block, 'alt') || stringProp(block, 'caption')}](${src})`);
        break;
      }
      case 'article-simulator': {
        const simId = stringProp(block, 'simulatorId') || 'anomaly-z-score';
        const scenario = stringProp(block, 'scenarioId');
        const title = stringProp(block, 'title');
        const caption = stringProp(block, 'caption');
        const attrs = [
          `id="${simId}"`,
          scenario ? `scenario="${scenario}"` : '',
          title ? `title="${title.replace(/"/g, "'")}"` : '',
          caption ? `caption="${caption.replace(/"/g, "'")}"` : '',
        ]
          .filter(Boolean)
          .join(' ');
        out.push(`:::simulator{${attrs}}`);
        break;
      }
      default:
        if (text) out.push(text);
    }
  }
  // Blank lines between blocks, but keep list items tight.
  const lines: string[] = [];
  let previousList = false;
  for (const entry of out) {
    const isList = /^(- |\d+\. )/.test(entry);
    if (lines.length && !(previousList && isList)) lines.push('');
    lines.push(entry);
    previousList = isList;
  }
  return lines.join('\n');
}

/** One section per heading: its title and the Markdown of the blocks below it. */
export function docSections(blocks: Block[]): { title: string; body: string }[] {
  const sections: { title: string; body: Block[] }[] = [];
  for (const block of blocks) {
    if (headingLevel(block.type)) {
      sections.push({ title: blockText(block.content), body: [] });
      continue;
    }
    sections[sections.length - 1]?.body.push(block);
  }
  return sections
    .filter((section) => section.title)
    .map((section) => ({ title: section.title.slice(0, 100), body: docMarkdown(section.body) }));
}

function docSummary(note: IdeaNote): string {
  return docMarkdown(docBlocks(note));
}

/** The page as a standalone Markdown file: the card title as its heading. */
export function docMarkdownFile(note: Pick<IdeaNote, 'title' | 'blocksJson' | 'body'>): string {
  const body = docMarkdown(docBlocks(note));
  const title = note.title.trim();
  return `${[title ? `# ${title}` : '', body].filter(Boolean).join('\n\n')}\n`;
}

type DocPageWidth = 'normal' | 'wide';

function docPageWidth(note: Pick<IdeaNote, 'meta'>): DocPageWidth {
  return note.meta.page === 'wide' ? 'wide' : 'normal';
}

// ---------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------

function Inline({
  html,
  className,
  as: Tag = 'p',
}: {
  html: string;
  className: string;
  as?: 'p' | 'h1' | 'h2' | 'h3' | 'li' | 'span';
}) {
  // Sanitised to inline marks only; the editor already writes a restricted subset.
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: sanitizeInline(html) }} />;
}

interface PreviewProps {
  note: IdeaNote;
  blocks: Block[];
  canEdit: boolean;
  onToggle: (block: Block) => void;
}

function CheckItem({
  block,
  canEdit,
  onToggle,
}: {
  block: Block;
  canEdit: boolean;
  onToggle: (block: Block) => void;
}) {
  const checked = prop(block, 'checked') === true;
  const toggle = (event: MouseEvent | KeyboardEvent) => {
    event.stopPropagation();
    if (!canEdit) return;
    onToggle(block);
  };
  return (
    <li className="idea-doc__check" data-checked={checked || undefined}>
      <div
        role="checkbox"
        aria-checked={checked}
        aria-label={blockText(block.content) || 'Checklist item'}
        tabIndex={canEdit ? 0 : -1}
        className="idea-doc__box"
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            toggle(event);
          }
        }}
      >
        {checked ? <CheckIcon size={10} strokeWidth={3} aria-hidden /> : null}
      </div>
      <Inline as="span" className="idea-doc__check-text" html={block.content || ''} />
    </li>
  );
}

function renderBlock(block: Block) {
  const level = headingLevel(block.type);
  if (level) {
    const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
    return (
      <Inline
        key={block.id}
        as={Tag}
        className={`idea-doc__h idea-doc__h${level}`}
        html={block.content || ''}
      />
    );
  }
  switch (block.type) {
    case 'quote':
      return (
        <blockquote key={block.id} className="idea-doc__quote">
          <Inline as="p" className="idea-doc__p" html={block.content || ''} />
        </blockquote>
      );
    case 'callout':
      return (
        <div
          key={block.id}
          className="idea-doc__callout"
          data-tone={stringProp(block, 'type') || 'info'}
        >
          <Inline as="p" className="idea-doc__p" html={block.content || ''} />
        </div>
      );
    case 'code':
      return (
        <pre
          key={block.id}
          className="idea-doc__code"
          data-lang={stringProp(block, 'language') || undefined}
        >
          {decodeEntities(block.content || '')}
        </pre>
      );
    case 'divider':
      return <hr key={block.id} className="idea-doc__hr" />;
    case 'image': {
      const src = imageSrc(block);
      if (!src) return null;
      return (
        <figure key={block.id} className="idea-doc__figure">
          <img
            className="idea-doc__img"
            src={src}
            alt={stringProp(block, 'alt') || stringProp(block, 'caption') || ''}
            draggable={false}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          {stringProp(block, 'caption') ? (
            <figcaption className="idea-doc__caption">{stringProp(block, 'caption')}</figcaption>
          ) : null}
        </figure>
      );
    }
    case 'article-simulator': {
      const simId = stringProp(block, 'simulatorId') || 'anomaly-z-score';
      return (
        <div
          key={block.id}
          className="idea-doc__simulator"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <SimulatorUnitView
            simulatorId={simId}
            customTitle={stringProp(block, 'title') || undefined}
            caption={stringProp(block, 'caption') || undefined}
            surface="canvas"
            compact
          />
        </div>
      );
    }
    default: {
      const text = blockText(block.content);
      if (!text) return <p key={block.id} className="idea-doc__p idea-doc__p--blank" aria-hidden />;
      return <Inline key={block.id} as="p" className="idea-doc__p" html={block.content || ''} />;
    }
  }
}

function renderList(blocks: Block[], props: PreviewProps) {
  const type = blocks[0]!.type;
  const key = `list-${blocks[0]!.id}`;
  if (type === 'check-list')
    return (
      <ul key={key} className="idea-doc__list idea-doc__list--check">
        {blocks.map((block) => (
          <CheckItem
            key={block.id}
            block={block}
            canEdit={props.canEdit}
            onToggle={props.onToggle}
          />
        ))}
      </ul>
    );
  const Tag = type === 'numbered-list' ? 'ol' : 'ul';
  return (
    <Tag
      key={key}
      className={`idea-doc__list idea-doc__list--${type === 'numbered-list' ? 'number' : 'bullet'}`}
    >
      {blocks.map((block) => (
        <Inline key={block.id} as="li" className="idea-doc__li" html={block.content || ''} />
      ))}
    </Tag>
  );
}

const DocPreview = memo(function DocPreview(props: PreviewProps) {
  const { note, blocks, canEdit } = props;
  if (docIsEmpty(blocks))
    return (
      <div className="idea-doc__page idea-doc__page--empty">
        <p className="idea-doc__empty">
          {canEdit ? 'Double-click or press Enter to write' : 'No content yet.'}
        </p>
      </div>
    );
  const nodes: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    if (LIST_TYPES.has(block.type)) {
      const run = [block];
      while (i + 1 < blocks.length && blocks[i + 1]!.type === block.type) run.push(blocks[++i]!);
      nodes.push(renderList(run, props));
      continue;
    }
    nodes.push(renderBlock(block));
  }
  return (
    <div className="idea-doc__page" aria-label={`${note.title || 'Untitled page'} — page`}>
      {nodes}
    </div>
  );
});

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

  useEffect(() => {
    if (readOnly) {
      dropTypedStart(note.id);
      return;
    }
    board.checkpoint();
    const typed = typedStartFor(note.id);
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

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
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
          title="Done (Esc · ⌘⏎)"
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

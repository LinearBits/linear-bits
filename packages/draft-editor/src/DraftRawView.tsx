/**
 * Read-only rendering of Draft.js raw content without draft-js. Idle board
 * cards use it so showing a formatted sticky costs a few DOM nodes, not the
 * editor bundle. Offsets in raw ranges count code points, so text is split
 * with `Array.from` before slicing.
 */
import { Fragment, memo, useMemo, type ReactNode } from 'react';
import { hasOwn } from './internal/hasOwn';
import { parseDraftRaw, type DraftRaw, type DraftRawBlock } from './raw';

export interface DraftRawViewProps {
  raw: string;
  className?: string | undefined;
  /** Shown when the document has no text at all. */
  empty?: ReactNode;
}

interface Segment {
  text: string;
  styles: string[];
  entity: string | number | null;
}

/** Split a block's text at every style/entity boundary, tagging each piece. */
function segments(block: DraftRawBlock): Segment[] {
  if (!block.text) return [];
  if (block.inlineStyleRanges.length === 0 && block.entityRanges.length === 0) {
    return [{ text: block.text, styles: [], entity: null }];
  }
  const chars = Array.from(block.text);
  if (!chars.length) return [];
  const cuts = new Set<number>([0, chars.length]);
  for (const range of block.inlineStyleRanges) {
    cuts.add(Math.min(range.offset, chars.length));
    cuts.add(Math.min(range.offset + range.length, chars.length));
  }
  for (const range of block.entityRanges) {
    cuts.add(Math.min(range.offset, chars.length));
    cuts.add(Math.min(range.offset + range.length, chars.length));
  }
  const bounds = [...cuts].sort((a, b) => a - b);
  const styleRanges =
    block.inlineStyleRanges.length > 1
      ? [...block.inlineStyleRanges].sort((a, b) => a.offset - b.offset)
      : block.inlineStyleRanges;
  const entityRanges =
    block.entityRanges.length > 1
      ? [...block.entityRanges].sort((a, b) => a.offset - b.offset)
      : block.entityRanges;
  const out: Segment[] = [];
  for (let index = 0; index < bounds.length - 1; index++) {
    const start = bounds[index]!;
    const end = bounds[index + 1]!;
    if (end <= start) continue;
    const styles: string[] = [];
    for (const range of styleRanges) {
      if (range.offset > start) break;
      if (range.offset + range.length >= end) styles.push(range.style);
    }
    let entity: string | number | null = null;
    for (const range of entityRanges) {
      if (range.offset > start) break;
      if (range.offset + range.length >= end) {
        entity = range.key;
        break;
      }
    }
    out.push({ text: chars.slice(start, end).join(''), styles, entity });
  }
  return out;
}

function styled(text: string, styles: readonly string[]): ReactNode {
  let node: ReactNode = text;
  for (const style of styles) {
    if (style === 'BOLD') node = <strong>{node}</strong>;
    else if (style === 'ITALIC') node = <em>{node}</em>;
    else if (style === 'UNDERLINE') node = <u>{node}</u>;
    else if (style === 'STRIKETHROUGH') node = <s>{node}</s>;
    else if (style === 'CODE') node = <code>{node}</code>;
  }
  return node;
}

function safeHref(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return /^(https?:|mailto:)/i.test(trimmed) ? trimmed : null;
}

/** An inlined upload or a web image; anything else (an SVG, a script URL) is not drawn. */
function safeImageSrc(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  const trimmed = src.trim();
  return /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed)
    ? trimmed
    : null;
}

/** The image an atomic block holds (the image plugin's IMAGE entity), if it is one. */
function atomicImage(block: DraftRawBlock, raw: DraftRaw): { src: string | null } | null {
  if (block.type !== 'atomic') return null;
  const key = block.entityRanges[0]?.key;
  const entity = key === undefined ? undefined : raw.entityMap[String(key)];
  if (entity?.type !== 'IMAGE' && entity?.type !== 'image') return null;
  return { src: safeImageSrc(entity.data?.src) };
}

function inline(block: DraftRawBlock, raw: DraftRaw): ReactNode {
  const parts = segments(block);
  if (!parts.length) return <br />;
  return parts.map((part, index) => {
    const entity = part.entity === null ? undefined : raw.entityMap[String(part.entity)];
    const href = entity?.type === 'LINK' ? safeHref(entity.data?.url) : null;
    const content = styled(part.text, part.styles);
    return href ? (
      <a
        key={index}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
      >
        {content}
      </a>
    ) : (
      <Fragment key={index}>{content}</Fragment>
    );
  });
}

const LIST_TAG: Record<string, 'ul' | 'ol'> = {
  'unordered-list-item': 'ul',
  'ordered-list-item': 'ol',
};

/** Own keys only: a peer-written type like `constructor` is a paragraph, not a list. */
function listTag(type: string): 'ul' | 'ol' | undefined {
  return hasOwn(LIST_TAG, type) ? LIST_TAG[type] : undefined;
}

interface ListNode {
  tag: 'ul' | 'ol';
  depth: number;
  items: { block: DraftRawBlock; children: ListNode[] }[];
}

/**
 * Nest consecutive list blocks by depth into ul/ol trees. A type change at
 * the same depth starts a sibling list, as Draft's own renderer does.
 */
function listForest(blocks: DraftRawBlock[]): ListNode[] {
  const roots: ListNode[] = [];
  // Each frame: the open list and the item list it hangs from.
  const stack: { list: ListNode; parent: ListNode[] }[] = [];
  for (const block of blocks) {
    const tag = listTag(block.type)!;
    while (stack.length && block.depth < stack[stack.length - 1]!.list.depth) stack.pop();
    let frame = stack[stack.length - 1];
    if (frame && block.depth > frame.list.depth) {
      const last = frame.list.items[frame.list.items.length - 1];
      const parent = last ? last.children : roots;
      const child: ListNode = { tag, depth: block.depth, items: [] };
      parent.push(child);
      frame = { list: child, parent };
      stack.push(frame);
    } else if (frame && frame.list.tag !== tag) {
      stack.pop();
      const sibling: ListNode = { tag, depth: frame.list.depth, items: [] };
      frame.parent.push(sibling);
      frame = { list: sibling, parent: frame.parent };
      stack.push(frame);
    } else if (!frame) {
      const root: ListNode = { tag, depth: block.depth, items: [] };
      roots.push(root);
      frame = { list: root, parent: roots };
      stack.push(frame);
    }
    frame.list.items.push({ block, children: [] });
  }
  return roots;
}

function renderList(list: ListNode, raw: DraftRaw, key: string): ReactNode {
  const Tag = list.tag;
  return (
    <Tag key={key}>
      {list.items.map(({ block, children }) => (
        <li key={block.key}>
          {inline(block, raw)}
          {children.map((child, index) => renderList(child, raw, `${block.key}-${index}`))}
        </li>
      ))}
    </Tag>
  );
}

function renderBlocks(raw: DraftRaw): ReactNode[] {
  const out: ReactNode[] = [];
  let index = 0;
  while (index < raw.blocks.length) {
    const block = raw.blocks[index]!;
    if (listTag(block.type)) {
      const run: DraftRawBlock[] = [];
      while (index < raw.blocks.length && listTag(raw.blocks[index]!.type)) {
        run.push(raw.blocks[index]!);
        index++;
      }
      out.push(...listForest(run).map((list) => renderList(list, raw, list.items[0]!.block.key)));
      continue;
    }
    if (block.type === 'code-block') {
      const run: DraftRawBlock[] = [];
      while (index < raw.blocks.length && raw.blocks[index]!.type === 'code-block') {
        run.push(raw.blocks[index]!);
        index++;
      }
      out.push(
        <pre key={run[0]!.key}>
          <code>{run.map((item) => item.text).join('\n')}</code>
        </pre>,
      );
      continue;
    }
    index++;
    const image = atomicImage(block, raw);
    if (image) {
      out.push(
        image.src ? (
          <img key={block.key} src={image.src} alt="Image" loading="lazy" />
        ) : (
          <p key={block.key}>[image]</p>
        ),
      );
      continue;
    }
    const content = inline(block, raw);
    switch (block.type) {
      case 'header-one':
        out.push(<h1 key={block.key}>{content}</h1>);
        break;
      case 'header-two':
        out.push(<h2 key={block.key}>{content}</h2>);
        break;
      case 'header-three':
      case 'header-four':
      case 'header-five':
      case 'header-six':
        out.push(<h3 key={block.key}>{content}</h3>);
        break;
      case 'blockquote':
        out.push(<blockquote key={block.key}>{content}</blockquote>);
        break;
      default:
        out.push(<p key={block.key}>{content}</p>);
    }
  }
  return out;
}

export const DraftRawView = memo(function DraftRawView({
  raw,
  className,
  empty,
}: DraftRawViewProps) {
  const parsed = useMemo(() => parseDraftRaw(raw), [raw]);
  const rendered = useMemo(() => {
    if (!parsed) return null;
    const hasText = parsed.blocks.some((block) => block.text.trim() || atomicImage(block, parsed));
    return hasText ? renderBlocks(parsed) : null;
  }, [parsed]);
  if (!rendered) return empty === undefined ? null : <>{empty}</>;
  return <div className={className ? `draft-raw ${className}` : 'draft-raw'}>{rendered}</div>;
});

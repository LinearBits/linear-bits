import { hasOwn } from '@/lib/runtime/hasOwn';
import { blocksFromJson, blocksJsonFromPlain } from '@linearbits/block-editor/serialize';
import { INLINE_TAGS as EDITOR_INLINE_TAGS } from '@linearbits/block-editor/inlineTags';
import type { Block } from '@linearbits/block-editor/types';
import type { IdeaNote } from './ideaBoardDocument';
import { escapeAttr } from './ideaHtmlEscape';

const HEADING_LEVEL: Record<string, 1 | 2 | 3> = {
  'heading-1': 1,
  'heading-2': 2,
  'heading-3': 3,
};

/** Own keys only: a peer-written type like `constructor` is a paragraph, not a heading. */
export function docHeadingLevel(type: string): 1 | 2 | 3 | undefined {
  return hasOwn(HEADING_LEVEL, type) ? HEADING_LEVEL[type] : undefined;
}

const INLINE_TAGS = new Set(EDITOR_INLINE_TAGS.filter((tag) => tag !== 'p'));
const TAG_RE =
  /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/y;
const HREF_RE = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

export function decodeDocEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeHref(value: string): string {
  const href = decodeDocEntities(value).trim();
  const control = Array.from(href).some((ch) => ch.charCodeAt(0) < 32);
  if (control || !/^(https?:\/\/|mailto:|\/|#)/i.test(href)) return '';
  if (!/^[/#]/.test(href)) return href;
  try {
    return new URL(href, window.location.origin).origin === window.location.origin ? href : '';
  } catch {
    return '';
  }
}

/** Inline-marks-only sanitiser for block content. */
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

/** The plain words of a block's content (editor content is an HTML string). */
export function docBlockText(content: string | undefined): string {
  return decodeDocEntities(
    (content || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

export function docBlockProp(block: Block, key: string): unknown {
  return (
    block.props?.[key] ?? (block as { meta?: Record<string, unknown> | undefined }).meta?.[key]
  );
}

export function docStringProp(block: Block, key: string): string {
  const value = docBlockProp(block, key);
  return typeof value === 'string' ? value : '';
}

export function docImageSrc(block: Block): string {
  const raw =
    docStringProp(block, 'url') || docStringProp(block, 'src') || (block.content || '').trim();
  return /^(?:https?:\/\/|data:image\/(?:png|jpe?g|webp|gif|avif|bmp)[;,])/i.test(raw) ? raw : '';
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

export function docSource(note: Pick<IdeaNote, 'blocksJson' | 'body'>): string {
  if (note.blocksJson.trim()) return note.blocksJson;
  return note.body ? blocksJsonFromPlain(note.body) : '';
}

function isBlankBlock(block: Block): boolean {
  if (block.type === 'divider' || block.type === 'article-simulator') return false;
  if (block.type === 'image') return !docImageSrc(block);
  return docBlockText(block.content).length === 0;
}

export function docIsEmpty(blocks: Block[]): boolean {
  return blocks.every(isBlankBlock);
}

export function docWordCount(blocks: Block[]): number {
  let words = 0;
  for (const block of blocks) {
    if (block.type === 'code') continue;
    const text = docBlockText(block.content);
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
    if (docBlockProp(block, 'checked') === true) done++;
  }
  return { done, total };
}

function inlineMarkdown(html: string): string {
  const inline = sanitizeInline(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<s>([\s\S]*?)<\/s>/gi, '~~$1~~')
    .replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]*>/g, '');
  return decodeDocEntities(inline).trim();
}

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
        out.push(`${'#'.repeat(docHeadingLevel(block.type) ?? 1)} ${text}`);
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
        out.push(`- [${docBlockProp(block, 'checked') === true ? 'x' : ' '}] ${text}`);
        break;
      case 'code': {
        const code = decodeDocEntities(block.content || '').replace(/\s+$/, '');
        const fence = code.includes('```') ? '~~~' : '```';
        out.push([`${fence}${docStringProp(block, 'language')}`, code, fence].join('\n'));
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
        const src = docImageSrc(block);
        if (src)
          out.push(`![${docStringProp(block, 'alt') || docStringProp(block, 'caption')}](${src})`);
        break;
      }
      case 'article-simulator': {
        const simId = docStringProp(block, 'simulatorId') || 'anomaly-z-score';
        const scenario = docStringProp(block, 'scenarioId');
        const title = docStringProp(block, 'title');
        const caption = docStringProp(block, 'caption');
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

export function docSections(blocks: Block[]): { title: string; body: string }[] {
  const sections: { title: string; body: Block[] }[] = [];
  for (const block of blocks) {
    if (docHeadingLevel(block.type)) {
      sections.push({ title: docBlockText(block.content), body: [] });
      continue;
    }
    sections[sections.length - 1]?.body.push(block);
  }
  return sections
    .filter((section) => section.title)
    .map((section) => ({ title: section.title.slice(0, 100), body: docMarkdown(section.body) }));
}

export function docSummary(note: IdeaNote): string {
  return docMarkdown(docBlocks(note));
}

export function docMarkdownFile(note: Pick<IdeaNote, 'title' | 'blocksJson' | 'body'>): string {
  const body = docMarkdown(docBlocks(note));
  const title = note.title.trim();
  return `${[title ? `# ${title}` : '', body].filter(Boolean).join('\n\n')}\n`;
}

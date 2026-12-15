/**
 * Scratch notes are block-editor documents (`@linearbits/block-editor`), but
 * the scratch store and the account-synced pad note both load on every page,
 * so this module speaks the block JSON shape without importing the editor.
 *
 * Two jobs: migrate a note written before blocks (markdown-ish text) into
 * paragraph / heading / list / checklist / code blocks without dropping a
 * line, and keep the plain-text projection the notes system searches and syncs.
 */

export interface ScratchNoteBlock {
  id: string;
  type: string;
  content: string;
  props: Record<string, unknown>;
}

let blockSeq = 0;

function blockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `block-${crypto.randomUUID()}`;
  }
  blockSeq += 1;
  return `block-${Date.now().toString(36)}-${blockSeq}`;
}

function block(type: string, content: string, props: Record<string, unknown> = {}) {
  return { id: blockId(), type, content, props } satisfies ScratchNoteBlock;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Blocks for a pre-block note. Every non-empty line survives as the content of
 * one block; fenced code keeps its lines (and language) in one code block.
 */
export function blocksFromMarkdown(text: string): ScratchNoteBlock[] {
  const blocks: ScratchNoteBlock[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let fence: { lang: string; lines: string[] } | null = null;
  for (const line of lines) {
    const fenceMatch = /^\s*```\s*([\w+#-]*)\s*$/.exec(line);
    if (fence) {
      if (fenceMatch) {
        blocks.push(
          block('code', escapeHtml(fence.lines.join('\n')), {
            language: fence.lang || 'plaintext',
          }),
        );
        fence = null;
      } else {
        fence.lines.push(line);
      }
      continue;
    }
    if (fenceMatch) {
      fence = { lang: fenceMatch[1] ?? '', lines: [] };
      continue;
    }
    if (!line.trim()) continue;
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(block(`heading-${heading[1]!.length}`, escapeHtml(heading[2]!)));
      continue;
    }
    const check = /^\s*[-*]\s+\[([ xX])\]\s?(.*)$/.exec(line);
    if (check) {
      blocks.push(block('check-list', escapeHtml(check[2]!), { checked: check[1] !== ' ' }));
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      blocks.push(block('bullet-list', escapeHtml(bullet[1]!)));
      continue;
    }
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      blocks.push(block('numbered-list', escapeHtml(numbered[1]!)));
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      blocks.push(block('quote', escapeHtml(quote[1]!)));
      continue;
    }
    blocks.push(block('paragraph', escapeHtml(line)));
  }
  // An unclosed fence is still the learner's code — never drop it.
  if (fence) {
    blocks.push(
      block('code', escapeHtml(fence.lines.join('\n')), { language: fence.lang || 'plaintext' }),
    );
  }
  return blocks.length ? blocks : [block('paragraph', '')];
}

export function blocksJsonFromMarkdown(text: string): string {
  return JSON.stringify(blocksFromMarkdown(text));
}

function isBlock(entry: unknown): entry is ScratchNoteBlock {
  return (
    entry !== null &&
    typeof entry === 'object' &&
    typeof (entry as ScratchNoteBlock).type === 'string' &&
    typeof (entry as ScratchNoteBlock).id === 'string'
  );
}

/**
 * Strict on purpose: a legacy note that happens to read as JSON ("[1, 2]") is
 * text, and treating it as an empty document would erase it.
 */
function parseBlocks(json: string): ScratchNoteBlock[] | null {
  if (!json.trim().startsWith('[')) return null;
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every(isBlock)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** True when `json` is a block document (a non-empty array of blocks), not legacy text. */
export function isBlocksJson(json: string): boolean {
  return parseBlocks(json) !== null;
}

/**
 * The plain-text projection: one line per text block, checklists keep their
 * box so a search for "[ ]" still finds open items. Code blocks keep their lines.
 */
export function plainTextFromNoteBlocks(json: string): string {
  const blocks = parseBlocks(json);
  if (blocks === null) return json;
  return blocks
    .map((entry) => {
      const text = stripHtml(typeof entry.content === 'string' ? entry.content : '').trimEnd();
      if (!text.trim()) return '';
      if (entry.type === 'check-list') return `[${entry.props?.checked ? 'x' : ' '}] ${text}`;
      if (entry.type === 'bullet-list') return `- ${text}`;
      return text;
    })
    .filter(Boolean)
    .join('\n');
}

/** A block that keeps something besides text: an inlined image, PDF or file, a link, gallery images. */
function holdsAttachment(entry: ScratchNoteBlock): boolean {
  const url = entry.props?.url;
  if (typeof url === 'string' && url.trim()) return true;
  const images = entry.props?.images;
  return Array.isArray(images) && images.length > 0;
}

/**
 * True when a note has anything to keep: text, or an attachment with no text
 * around it. A note holding only an image or a PDF is not empty.
 */
export function noteBlocksHaveContent(json: string): boolean {
  if (plainTextFromNoteBlocks(json).trim()) return true;
  return parseBlocks(json)?.some(holdsAttachment) ?? false;
}

/**
 * `extra`'s blocks after `base`'s, as one document. Both sides go through
 * `noteBlocksJson`, so legacy text is migrated rather than dropped, and an id
 * already used by `base` is reissued so the editor never sees two blocks share one.
 */
export function appendNoteBlocks(base: string, extra: string): string {
  const head = parseBlocks(noteBlocksJson(base)) ?? [];
  const tail = parseBlocks(noteBlocksJson(extra)) ?? [];
  const seen = new Set(head.map((entry) => entry.id));
  return JSON.stringify([
    ...head,
    ...tail.map((entry) => (seen.has(entry.id) ? { ...entry, id: blockId() } : entry)),
  ]);
}

/** The block document of a scratch note tab, migrating text written before blocks. */
export function noteBlocksJson(content: string): string {
  return isBlocksJson(content) ? content : blocksJsonFromMarkdown(content);
}

const PAD_BLOCKS_RE = /\n*<!--scratch-blocks\n([\s\S]*?)\n-->\s*$/;

/**
 * The synced pad note (`SCRATCH_PAD_ITEM_ID`) carries the plain-text projection
 * first — what `/api/notes`, search, and every other note reader see — and the
 * block document after it in a trailing comment, the way interview notes keep
 * `<!--interview-blocks-->` beside their free text. `>` is escaped so a note
 * containing "-->" cannot end the comment early.
 */
export function encodePadNote(blocksJson: string): string {
  const plain = plainTextFromNoteBlocks(blocksJson);
  // Empty means nothing to keep: an attachment with no text is still the learner's note.
  if (!plain.trim() && !parseBlocks(blocksJson)?.some(holdsAttachment)) return '';
  return `${plain}\n\n<!--scratch-blocks\n${blocksJson.replace(/>/g, '\\u003e')}\n-->`;
}

/**
 * Undo `encodePadNote`'s `>` → `\u003e`. Only a backslash run of odd length
 * escapes: the learner's own text `\u003e` is stored as `\\u003e` and must stay.
 */
function unescapeCommentSafeJson(json: string): string {
  return json.replace(/(\\+)u003e/gi, (whole, slashes: string) =>
    slashes.length % 2 === 1 ? `${slashes.slice(1)}>` : whole,
  );
}

/** Blocks and plain text of a pad note; a pre-block note is migrated from its text. */
export function decodePadNote(body: string): { blocksJson: string; plain: string } {
  const match = PAD_BLOCKS_RE.exec(body);
  if (match) {
    const plain = body.slice(0, match.index);
    const blocksJson = unescapeCommentSafeJson(match[1]!);
    if (isBlocksJson(blocksJson)) return { blocksJson, plain };
    return { blocksJson: blocksJsonFromMarkdown(plain), plain };
  }
  return { blocksJson: blocksJsonFromMarkdown(body), plain: body };
}

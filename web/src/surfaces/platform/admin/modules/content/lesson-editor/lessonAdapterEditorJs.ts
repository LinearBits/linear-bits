import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isLessonEmbedProvider,
  isSafeEmbedUrl,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';
import { type CalloutTone, type LessonBlock, type LessonStep, isCalloutTone } from './lessonBlocks';
import {
  htmlToMarkdown,
  markdownToHtml,
  plainFieldText,
  plainTextToHtml,
  toPlainText,
} from './inlineMarkdown';
import {
  type EditorBlock,
  type EditorData,
  bool,
  codeRun,
  listItemsToStrings,
  parseLessonBlocks,
  positiveInt,
  str,
  tableContentToEditor,
  tableRowsFromEditor,
} from './lessonAdapterCommon';

export function lessonBlocksToEditorData(blocks: LessonBlock[]): EditorData {
  const out: EditorBlock[] = [];
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        out.push({
          type: 'header',
          data: { text: plainTextToHtml(block.text), level: block.level === 3 ? 3 : 2 },
        });
        break;
      case 'prose':
        out.push({ type: 'paragraph', data: { text: markdownToHtml(block.text) } });
        break;
      case 'callout':
        out.push({
          type: 'callout',
          data: { tone: block.tone, title: block.title ?? '', text: markdownToHtml(block.text) },
        });
        break;
      case 'code':
        out.push({
          type: 'code',
          data: {
            lang: block.lang ?? '',
            code: block.code ?? '',
            caption: block.caption ?? '',
            ...(block.id ? { id: block.id } : {}),
            ...(block.run ? { run: block.run } : {}),
          },
        });
        break;
      case 'list': {
        const items = Array.isArray(block.items) ? block.items : [];
        if (!items.length) break;
        out.push({
          type: 'list',
          data: {
            style: block.ordered ? 'ordered' : 'unordered',
            items: items.map(markdownToHtml),
          },
        });
        break;
      }
      case 'steps': {
        const steps = Array.isArray(block.steps) ? block.steps : [];
        if (!steps.length) break;
        out.push({
          type: 'steps',
          data: {
            steps: steps.map((s) => ({
              title: s.title ?? '',
              caption: markdownToHtml(s.caption),
            })),
          },
        });
        break;
      }
      case 'keyPoints': {
        const points = Array.isArray(block.points) ? block.points : [];
        if (!points.length) break;
        out.push({ type: 'keyPoints', data: { points: points.map(markdownToHtml) } });
        break;
      }
      case 'problemRef':
        out.push({ type: 'problemRef', data: { itemId: block.itemId, note: block.note ?? '' } });
        break;
      case 'divider':
        out.push({ type: 'delimiter', data: {} });
        break;
      case 'image':
        out.push({
          type: 'image',
          data: {
            url: block.src,
            caption: plainTextToHtml(block.caption ?? block.alt ?? ''),
            ...(block.alt && block.alt !== block.caption ? { alt: block.alt } : {}),
            withBorder: Boolean(block.withBorder),
            withBackground: Boolean(block.withBackground),
            stretched: Boolean(block.stretched),
            ...(block.width != null ? { width: block.width } : {}),
            ...(block.height != null ? { height: block.height } : {}),
          },
        });
        break;
      case 'media':
        out.push({
          type: 'media',
          data: { mediaType: block.mediaType, src: block.src, caption: block.caption ?? '' },
        });
        break;
      case 'table':
        out.push({
          type: 'table',
          data: {
            withHeadings: Boolean(block.withHeadings),
            content: tableContentToEditor(block.rows),
          },
        });
        break;
      case 'embed':
        out.push({
          type: 'embed',
          data: {
            service: block.provider,
            source: block.source,
            embed: block.embedUrl,
            caption: plainTextToHtml(block.caption ?? ''),
            ...(block.width != null ? { width: block.width } : {}),
            ...(block.height != null ? { height: block.height } : {}),
          },
        });
        break;
      case 'html':
        out.push({ type: 'raw', data: { html: block.html } });
        break;
    }
  }
  return { blocks: out };
}

// ---------------------------------------------------------------------------
// Editor.js data -> LessonBlock[] (for saving)
// ---------------------------------------------------------------------------

export function editorDataToLessonBlocks(data: EditorData): LessonBlock[] {
  const out: LessonBlock[] = [];
  for (const block of data.blocks ?? []) {
    const d = block.data ?? {};
    switch (block.type) {
      case 'header': {
        const text = toPlainText(str(d.text));
        if (!text) break;
        out.push({ kind: 'heading', level: Number(d.level) === 3 ? 3 : 2, text });
        break;
      }
      case 'paragraph': {
        const text = htmlToMarkdown(str(d.text));
        if (text) out.push({ kind: 'prose', text });
        break;
      }
      case 'callout': {
        const text = htmlToMarkdown(str(d.text));
        const title = plainFieldText(str(d.title));
        if (!text && !title) break;
        const tone: CalloutTone = isCalloutTone(d.tone) ? d.tone : 'note';
        out.push({ kind: 'callout', tone, ...(title ? { title } : {}), text });
        break;
      }
      case 'code': {
        const code = str(d.code);
        if (!code.trim()) break;
        const caption = plainFieldText(str(d.caption));
        const id = str(d.id).trim();
        const run = codeRun(d.run);
        out.push({
          kind: 'code',
          ...(id ? { id } : {}),
          lang: str(d.lang),
          code,
          ...(caption ? { caption } : {}),
          ...(run ? { run } : {}),
        });
        break;
      }
      case 'list': {
        const items = listItemsToStrings(d.items);
        if (!items.length) break;
        out.push({ kind: 'list', ordered: str(d.style) === 'ordered', items });
        break;
      }
      case 'checklist': {
        // Preserve checked state as markdown task markers (LessonBlock has no checklist kind).
        const items = (
          Array.isArray(d.items)
            ? d.items.map((item) => {
                if (item && typeof item === 'object') {
                  const o = item as { text?: unknown; checked?: unknown };
                  const text = htmlToMarkdown(str(o.text));
                  if (!text) return '';
                  return `${o.checked === true ? '[x]' : '[ ]'} ${text}`;
                }
                return htmlToMarkdown(str(item));
              })
            : []
        ).filter((text) => text.length > 0);
        if (items.length) out.push({ kind: 'list', ordered: false, items });
        break;
      }
      case 'quote': {
        // LessonBlock has no quote kind — keep as a callout titled "Quote" (or caption).
        const text = htmlToMarkdown(str(d.text));
        const caption = toPlainText(str(d.caption));
        if (!text && !caption) break;
        out.push({
          kind: 'callout',
          tone: 'note',
          title: caption || 'Quote',
          text: text || caption,
        });
        break;
      }
      case 'delimiter': {
        out.push({ kind: 'divider' });
        break;
      }
      case 'steps': {
        const raw = Array.isArray(d.steps) ? d.steps : [];
        const steps: LessonStep[] = [];
        for (const entry of raw) {
          const o = (entry ?? {}) as Record<string, unknown>;
          const caption = htmlToMarkdown(str(o.caption));
          if (!caption) continue;
          const title = plainFieldText(str(o.title));
          steps.push(title ? { title, caption } : { caption });
        }
        if (steps.length) out.push({ kind: 'steps', steps });
        break;
      }
      case 'keyPoints': {
        const raw = Array.isArray(d.points) ? d.points : [];
        const points = raw.map((p) => htmlToMarkdown(str(p))).filter((p) => p.length > 0);
        if (points.length) out.push({ kind: 'keyPoints', points });
        break;
      }
      case 'problemRef': {
        const itemId = str(d.itemId).trim();
        if (!itemId) break;
        const note = plainFieldText(str(d.note));
        out.push({ kind: 'problemRef', itemId, ...(note ? { note } : {}) });
        break;
      }
      case 'image': {
        const src = str(d.url).trim();
        if (!isLessonImageUrl(src)) break;
        const caption = toPlainText(str(d.caption));
        const alt = plainFieldText(str(d.alt)) || caption;
        const width = positiveInt(d.width);
        const height = positiveInt(d.height);
        out.push({
          kind: 'image',
          src,
          ...(alt ? { alt } : {}),
          ...(caption ? { caption } : {}),
          ...(bool(d.withBorder) ? { withBorder: true } : {}),
          ...(bool(d.withBackground) ? { withBackground: true } : {}),
          ...(bool(d.stretched) ? { stretched: true } : {}),
          ...(width != null ? { width } : {}),
          ...(height != null ? { height } : {}),
        });
        break;
      }
      case 'media': {
        const src = str(d.src).trim();
        if (!isLessonMediaUrl(src)) break;
        if (d.mediaType !== 'video' && d.mediaType !== 'audio') break;
        const caption = plainFieldText(str(d.caption));
        out.push({ kind: 'media', mediaType: d.mediaType, src, ...(caption ? { caption } : {}) });
        break;
      }
      case 'table': {
        const rows = tableRowsFromEditor(d.content);
        if (!rows.length) break;
        out.push({
          kind: 'table',
          rows,
          ...(bool(d.withHeadings) ? { withHeadings: true } : {}),
        });
        break;
      }
      case 'embed': {
        const provider = str(d.service).trim().toLowerCase();
        const source = str(d.source).trim();
        const embedUrl = str(d.embed).trim();
        if (!isLessonEmbedProvider(provider)) break;
        if (!isHttpsUrl(source) || !isSafeEmbedUrl(embedUrl, provider)) break;
        const caption = toPlainText(str(d.caption));
        const width = positiveInt(d.width);
        const height = positiveInt(d.height);
        out.push({
          kind: 'embed',
          provider,
          source,
          embedUrl,
          ...(caption ? { caption } : {}),
          ...(width != null ? { width } : {}),
          ...(height != null ? { height } : {}),
        });
        break;
      }
      case 'raw': {
        const html = sanitizeLessonHtml(str(d.html));
        if (!html) break;
        out.push({ kind: 'html', html });
        break;
      }
      default: {
        // Unknown Editor.js tools: keep readable prose rather than silently dropping.
        const fallback = htmlToMarkdown(str(d.text ?? d.content ?? d.code ?? ''));
        if (fallback) {
          out.push({
            kind: 'prose',
            text: `*[Unsupported block: ${block.type}]*\n\n${fallback}`,
          });
        }
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// lesson_body string <-> Editor.js data (what ContentModule stores in itemDraft)
// ---------------------------------------------------------------------------

export function lessonBodyStringToEditorData(value: string): EditorData {
  const trimmed = value.trim();
  if (!trimmed) return { blocks: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { blocks: [] };
  }
  return lessonBlocksToEditorData(parseLessonBlocks(parsed));
}

/** Serialize back to the `{ blocks: [...] }` string ContentModule already persists. */
export function editorDataToLessonBodyString(data: EditorData): string {
  const blocks = editorDataToLessonBlocks(data);
  if (!blocks.length) return '';
  return JSON.stringify({ blocks }, null, 2);
}

/**
 * Normalize a lesson_body JSON payload through the same safety gates as the visual
 * editor (https images, allowlisted embeds, sanitized HTML). Used on save so JSON
 * mode cannot bypass the adapter.
 */
export function normalizeLessonBodyPayload(parsed: unknown): { blocks: LessonBlock[] } | null {
  try {
    const rough = parseLessonBlocks(parsed);
    if (!rough.length) return null;
    const blocks = editorDataToLessonBlocks(lessonBlocksToEditorData(rough));
    if (!blocks.length) return null;
    return { blocks };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// LessonBlock[] <-> First-party BlockEditor (Block[])
// ---------------------------------------------------------------------------

/**
 * The editor blocks `blockEditorToLessonBlocks` saves and reloads as themselves.
 * The lesson block editors offer only these: anything else is dropped or
 * changes type on save.
 */

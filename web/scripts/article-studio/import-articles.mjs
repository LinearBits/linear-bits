#!/usr/bin/env node
/**
 * Markdown in, block-editor articles out.
 *
 * `content/articles/<series-id>/` is the authored source: one `series.json`
 * plus one `NN-slug.md` per article. This checks that source against the house
 * rules, then writes each article body as a block-editor document (see
 * `src/surfaces/learning/article-studio/articleDocFormat.ts`) into
 * `src/surfaces/learning/article-studio/generated/` — the same document the Studio edits
 * and the reader renders. The app never parses Markdown at runtime: a
 * malformed heading is a build error here, not a blank panel in front of a reader.
 *
 * Adding an article is: drop the `.md` in, run `npm run articles:import`.
 * Adding a series is: make the folder, write its `series.json`, same command.
 *
 *   npm run articles:import            write the modules
 *   npm run articles:check             fail if they are out of date
 */

import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// The block format is shared with the app; Node strips its types on import.
import { articleBlocksToDoc } from '../../src/surfaces/learning/article-studio/articleDocFormat.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = path.resolve(HERE, '../..');
const CONTENT_ROOT = path.join(LEARN_ROOT, 'content', 'articles');
const OUT_ROOT = path.join(
  LEARN_ROOT,
  'src',
  'surfaces',
  'learning',
  'article-studio',
  'generated',
);

/** Where the importer parks figures it finds in the Markdown. */
const FIGURE_URL_BASE = '/articles/figures/';

export const SITE_ORIGIN = 'https://linearbits.com';
const PUBLIC_ROOT = path.join(LEARN_ROOT, 'public');
const FEED_FILE = path.join(PUBLIC_ROOT, 'articles', 'feed.xml');

/** Every article opens with a header illustration from here; see scripts/article-art. */
const HERO_DIR = path.join(PUBLIC_ROOT, 'articles', 'heroes');
const HERO_URL_BASE = '/articles/heroes/';
const SCENE_CAST = new Set(['tya', 'leo', 'ness', 'link', 'bruno']);
const SCENE_SETTINGS = new Set(['hall', 'study', 'workshop', 'archive', 'observatory', 'gallery']);
const SCENE_URL_BASE = '/articles/scenes/';
const ARCS_FILE = path.join(CONTENT_ROOT, 'article-arcs.json');
const VISUALS_FILE = path.join(CONTENT_ROOT, 'article-visuals.json');
const COVER_DIR = path.join(PUBLIC_ROOT, 'articles', 'covers');
const COVER_URL_BASE = '/articles/covers/';

/** Silent reading speed for this kind of prose, and what a figure costs to read. */
const WORDS_PER_MINUTE = 230;
const WORDS_PER_FIGURE = 45;

/** Paths under /learn/articles that are pages, not articles. */
const RESERVED_SLUGS = new Set(['library']);

/** The emblems a series may choose; the reader maps each to an icon. */
const EMBLEMS = new Set(['brain', 'castle', 'cpu', 'map', 'book']);

class ArticleSourceError extends Error {
  constructor(file, message) {
    super(`${path.relative(LEARN_ROOT, file)}: ${message}`);
    this.name = 'ArticleSourceError';
  }
}

/* ------------------------------------------------------------------ inline */

const INLINE_PATTERN =
  /(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\b_[^_]+_\b|(?<![A-Za-z0-9])_[^_]+_(?![A-Za-z0-9]))/g;

/**
 * The four inline marks the articles actually use. Code is matched first so a
 * `*` inside a code span stays literal.
 */
export function parseInline(text) {
  const spans = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const token = match[0];
    if (match.index > cursor) {
      spans.push({ kind: 'text', text: text.slice(cursor, match.index) });
    }
    cursor = match.index + token.length;
    if (token.startsWith('`')) {
      spans.push({ kind: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const split = token.indexOf('](');
      spans.push({
        kind: 'link',
        text: token.slice(1, split),
        href: token.slice(split + 2, -1),
      });
    } else if (token.startsWith('**')) {
      spans.push({ kind: 'strong', text: token.slice(2, -2) });
    } else {
      // `*em*` and `_em_` both reach here: Prettier rewrites the first form as
      // the second, and an article that has been through it must still import.
      spans.push({ kind: 'em', text: token.slice(1, -1) });
    }
  }
  if (cursor < text.length) spans.push({ kind: 'text', text: text.slice(cursor) });
  return spans.filter((span) => span.kind !== 'text' || span.text.length > 0);
}

/** Inline marks removed — for headings ids, card blurbs and source lines. */
export function plainText(text) {
  return parseInline(text)
    .map((span) => span.text)
    .join('');
}

export function headingId(text) {
  return plainText(text)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/* ------------------------------------------------------------ front matter */

/**
 * The tiny slice of YAML the articles use: `key: value` and `key: [a, b]`.
 * A real parser would be a dependency for four shapes we control ourselves.
 */
export function parseFrontMatter(raw, file) {
  if (!raw.startsWith('---\n')) throw new ArticleSourceError(file, 'missing front matter');
  const end = raw.indexOf('\n---', 4);
  if (end === -1) throw new ArticleSourceError(file, 'unterminated front matter');
  const head = raw.slice(4, end);
  const body = raw.slice(raw.indexOf('\n', end + 1) + 1);
  const data = {};
  for (const line of head.split('\n')) {
    if (!line.trim()) continue;
    const split = line.indexOf(':');
    if (split === -1)
      throw new ArticleSourceError(file, `front-matter line is not key: value — ${line}`);
    const key = line.slice(0, split).trim();
    let value = line.slice(split + 1).trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((entry) => unquote(entry.trim()))
        .filter(Boolean);
      continue;
    }
    data[key] = unquote(value);
  }
  return { data, body };
}

function unquote(value) {
  if (
    value.length > 1 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

/* -------------------------------------------------------------------- body */

const FIGURE_LINE = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/;
const CAPTION_LINE = /^[*_]([^*_].*)[*_]\s*$/;
const ORDERED_ITEM = /^(\d+)\.\s+(.*)$/;
const SIMULATOR_FENCE = /^:::simulator\{([^}]*)\}(?::::)?\s*$/;
const CODE_FENCE = /^```\s*([\w+#.-]*)\s*$/;

/**
 * Markdown to blocks. The subset is deliberate — everything the articles use
 * and nothing else, so an unsupported construct shows up as a plain paragraph
 * in review rather than silently rendering as markup.
 */
export function parseBody(body, file) {
  const lines = body.split('\n');
  const blocks = [];
  const sources = [];
  let inSources = false;
  let index = 0;

  const flushParagraph = (buffer) => {
    if (buffer.length === 0) return;
    blocks.push({ kind: 'paragraph', spans: parseInline(buffer.join(' ')) });
    buffer.length = 0;
  };

  const paragraph = [];
  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph(paragraph);
      index += 1;
      continue;
    }

    // The H1 repeats the front-matter title, and the reader shows that.
    if (trimmed.startsWith('# ')) {
      flushParagraph(paragraph);
      index += 1;
      continue;
    }

    if (trimmed === '---') {
      flushParagraph(paragraph);
      blocks.push({ kind: 'divider' });
      index += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushParagraph(paragraph);
      const text = trimmed.slice(4).trim();
      // Sources close the article: from here the list is citations, not prose.
      if (/^sources$/i.test(plainText(text))) {
        inSources = true;
        index += 1;
        continue;
      }
      blocks.push({ kind: 'heading', level: 3, text, id: headingId(text) });
      index += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph(paragraph);
      inSources = false;
      const text = trimmed.slice(3).trim();
      blocks.push({ kind: 'heading', level: 2, text, id: headingId(text) });
      index += 1;
      continue;
    }

    const codeFence = CODE_FENCE.exec(trimmed);
    if (codeFence) {
      flushParagraph(paragraph);
      const codeLines = [];
      index += 1;
      while (index < lines.length && lines[index].trim() !== '```') {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length && lines[index].trim() === '```') index += 1;
      const codeText = codeLines.join('\n');
      if (codeText.trim()) {
        blocks.push({ kind: 'paragraph', spans: [{ kind: 'code', text: codeText }] });
      }
      continue;
    }

    const simMatch = SIMULATOR_FENCE.exec(trimmed);
    if (simMatch) {
      flushParagraph(paragraph);
      const attrs = simMatch[1] ?? '';
      const simulatorId = (/id="((?:\\"|[^"])*)"/.exec(attrs)?.[1] ?? '')
        .replace(/\\"/g, '"')
        .trim();
      if (!simulatorId) {
        throw new ArticleSourceError(file, ':::simulator block requires id="..."');
      }
      const title = (/title="((?:\\"|[^"])*)"/.exec(attrs)?.[1] ?? '').replace(/\\"/g, '"').trim();
      let caption = (/caption="((?:\\"|[^"])*)"/.exec(attrs)?.[1] ?? '')
        .replace(/\\"/g, '"')
        .trim();
      index += 1;
      if (index < lines.length && lines[index].trim() === ':::') index += 1;
      blocks.push({
        kind: 'simulator',
        simulatorId,
        ...(title ? { title } : {}),
        ...(caption ? { caption } : {}),
      });
      continue;
    }

    const figure = FIGURE_LINE.exec(trimmed);
    if (figure) {
      flushParagraph(paragraph);
      const [, alt, src] = figure;
      let caption;
      const next = (lines[index + 1] ?? '').trim();
      const captionMatch = CAPTION_LINE.exec(next);
      if (captionMatch) {
        caption = plainText(captionMatch[1].trim());
        index += 1;
      }
      blocks.push({
        kind: 'figure',
        src: figureUrl(src, file),
        alt,
        ...(caption ? { caption } : {}),
      });
      index += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph(paragraph);
      const quoted = [];
      while (index < lines.length && lines[index].trim().startsWith('>')) {
        quoted.push(lines[index].trim().replace(/^>\s?/, ''));
        index += 1;
      }
      const callout = CALLOUT_OPEN.exec(quoted[0] ?? '');
      blocks.push(
        callout
          ? parseCallout(callout, quoted.slice(1))
          : { kind: 'quote', spans: parseInline(quoted.join(' ').trim()) },
      );
      continue;
    }

    if (trimmed.startsWith('- ') || ORDERED_ITEM.test(trimmed)) {
      flushParagraph(paragraph);
      const ordered = !trimmed.startsWith('- ');
      const items = [];
      while (index < lines.length) {
        const candidate = lines[index].trim();
        if (!candidate) break;
        const orderedMatch = ORDERED_ITEM.exec(candidate);
        if (ordered && orderedMatch) items.push(orderedMatch[2]);
        else if (!ordered && candidate.startsWith('- ')) items.push(candidate.slice(2));
        else break;
        index += 1;
      }
      if (inSources) {
        sources.push(
          ...items.map((item) => {
            const spans = parseInline(item);
            return spans.some((span) => span.kind === 'link')
              ? spans
              : spans.map((span) => span.text).join('');
          }),
        );
      } else {
        blocks.push({ kind: 'list', ordered, items: items.map(parseInline) });
      }
      continue;
    }

    // The article files end with their own "Next:" link. The reader builds a
    // pager from the series order, so a hardcoded one would go stale.
    if (/^[*_](next|this is the final part)/i.test(trimmed)) {
      flushParagraph(paragraph);
      index += 1;
      continue;
    }

    paragraph.push(trimmed);
    index += 1;
  }
  flushParagraph(paragraph);

  // A divider immediately before the sources heading was punctuation for that
  // heading, and the heading is gone.
  while (blocks.length > 0 && blocks[blocks.length - 1].kind === 'divider') blocks.pop();

  // Headings and callouts are outline anchors; a repeated id breaks both.
  const ids = new Set();
  for (const block of blocks) {
    if (block.id === undefined) continue;
    if (ids.has(block.id)) throw new ArticleSourceError(file, `duplicate heading id ${block.id}`);
    ids.add(block.id);
  }

  return { blocks, sources };
}

/* ------------------------------------------------------------------ video */

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
]);

/**
 * The companion video for an article, as a bare YouTube id. Authors paste
 * whatever the share button gave them — a watch URL, a youtu.be link, a Shorts
 * link or the id itself — and all of them normalise to the same eleven
 * characters, so the reader builds one embed URL and nothing else ever has to
 * parse a link. Anything that is not recognisably a YouTube video fails the
 * import: an embed that points nowhere is a black rectangle in front of a reader.
 */
export function youtubeId(value, file) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (YOUTUBE_ID.test(raw)) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ArticleSourceError(file, `\`video\` is neither a YouTube id nor a URL — ${raw}`);
  }
  if (!YOUTUBE_HOSTS.has(url.hostname)) {
    throw new ArticleSourceError(file, `\`video\` must be a YouTube link — ${raw}`);
  }
  const segments = url.pathname.split('/').filter(Boolean);
  const candidate =
    url.hostname === 'youtu.be'
      ? segments[0]
      : (url.searchParams.get('v') ??
        (['embed', 'shorts', 'live', 'v'].includes(segments[0] ?? '') ? segments[1] : undefined));
  if (!candidate || !YOUTUBE_ID.test(candidate)) {
    throw new ArticleSourceError(file, `could not find a video id in \`video\` — ${raw}`);
  }
  return candidate;
}

/* ---------------------------------------------------------------- callouts */

const CALLOUT_OPEN = /^\[!(KEY|SUMMARY|TRY|MYTH|EVIDENCE|NOTE)\]\s*(.*)$/i;

/** What a callout is called when its opening line names only its kind. */
const CALLOUT_TITLES = {
  key: 'The key idea',
  summary: 'What to remember',
  try: 'Try this',
  myth: 'The popular version',
  evidence: 'The evidence',
  note: 'A note',
};

/**
 * `> [!KEY] Optional title` followed by more `>` lines: paragraphs separated by
 * a bare `>`, and `- ` lines gathered as a list. The house structure uses five
 * of these — the idea, the myth, the evidence, what to remember, something to
 * try — so every article can be skimmed the same way.
 */
export function parseCallout(open, lines) {
  const tone = open[1].toLowerCase();
  const title = plainText(open[2].trim()) || CALLOUT_TITLES[tone];
  const paragraphs = [];
  const items = [];
  let buffer = [];
  const flush = () => {
    if (buffer.length > 0) paragraphs.push(parseInline(buffer.join(' ')));
    buffer = [];
  };
  for (const raw of lines) {
    const text = raw.trim();
    if (!text) flush();
    else if (text.startsWith('- ')) {
      flush();
      items.push(parseInline(text.slice(2)));
    } else buffer.push(text);
  }
  flush();
  return { kind: 'callout', tone, title, id: headingId(title), paragraphs, items };
}

/** Words a reader actually reads: prose, lists, callouts, captions — not citations. */
export function readingMinutes(blocks) {
  const words = (value) => value.split(/\s+/).filter(Boolean).length;
  const spanWords = (spans) => spans.reduce((total, span) => total + words(span.text), 0);
  let total = 0;
  for (const block of blocks) {
    if (block.kind === 'paragraph' || block.kind === 'quote') total += spanWords(block.spans);
    else if (block.kind === 'heading') total += words(block.text);
    else if (block.kind === 'scene')
      total += words(block.action) + words(block.interaction ?? '') + words(block.meaning);
    else if (block.kind === 'list')
      total += block.items.reduce((sum, item) => sum + spanWords(item), 0);
    else if (block.kind === 'figure') total += WORDS_PER_FIGURE + words(block.caption ?? '');
    else if (block.kind === 'simulator')
      total += WORDS_PER_FIGURE + words(block.title ?? '') + words(block.caption ?? '');
    else if (block.kind === 'callout') {
      total += words(block.title);
      total += [...block.paragraphs, ...block.items].reduce(
        (sum, spans) => sum + spanWords(spans),
        0,
      );
    }
  }
  return Math.max(1, Math.round(total / WORDS_PER_MINUTE));
}

function figureUrl(src, file) {
  const name = src.split('/').pop();
  if (!name) throw new ArticleSourceError(file, `figure has no filename — ${src}`);
  return `${FIGURE_URL_BASE}${name}`;
}

async function withScenes(blocks, dir, slug, seriesId, articleFile, arc) {
  const sceneFile = path.join(dir, 'scenes', `${slug}.json`);
  let scenes;
  try {
    scenes = JSON.parse(await readFile(sceneFile, 'utf8'));
  } catch (error) {
    throw new ArticleSourceError(sceneFile, `missing or invalid scene manifest: ${error.message}`);
  }
  if (!Array.isArray(scenes))
    throw new ArticleSourceError(sceneFile, 'scene manifest must be an array');
  const headings = blocks.filter((block) => block.kind === 'heading' && block.level === 2);
  if (scenes.length !== headings.length) {
    throw new ArticleSourceError(
      sceneFile,
      `expected ${headings.length} main-idea scenes, found ${scenes.length}`,
    );
  }
  if (arc.rooms.length !== headings.length) {
    throw new ArticleSourceError(ARCS_FILE, `${slug} needs one connected beat per main idea`);
  }
  const bySection = new Map();
  for (const scene of scenes) {
    if (typeof scene !== 'object' || !scene || Array.isArray(scene)) {
      throw new ArticleSourceError(sceneFile, 'each scene must be an object');
    }
    if (bySection.has(scene.section)) {
      throw new ArticleSourceError(sceneFile, `duplicate scene for ${scene.section}`);
    }
    if (!SCENE_CAST.has(scene.cast) || !SCENE_SETTINGS.has(scene.setting)) {
      throw new ArticleSourceError(sceneFile, `invalid cast or room setting for ${scene.section}`);
    }
    if (scene.supportCast !== undefined || scene.interaction !== undefined) {
      if (
        !SCENE_CAST.has(scene.supportCast) ||
        scene.supportCast === scene.cast ||
        typeof scene.interaction !== 'string' ||
        scene.interaction.trim().length < 30
      ) {
        throw new ArticleSourceError(
          sceneFile,
          `${scene.section} needs a distinct active supporting actor`,
        );
      }
    }
    for (const field of ['section', 'room', 'action', 'meaning', 'probe']) {
      const minimum = field === 'section' || field === 'room' ? 3 : 20;
      if (typeof scene[field] !== 'string' || scene[field].trim().length < minimum) {
        throw new ArticleSourceError(sceneFile, `${field} is too short for ${scene.section}`);
      }
    }
    if (!Number.isInteger(scene.stop) || scene.stop < 1) {
      throw new ArticleSourceError(
        sceneFile,
        `stop must be a positive integer for ${scene.section}`,
      );
    }
    bySection.set(scene.section, scene);
  }
  if (!scenes.some((scene) => scene.supportCast)) {
    throw new ArticleSourceError(
      sceneFile,
      `${slug} needs a room with an interacting supporting actor`,
    );
  }
  const result = [];
  let stop = 0;
  for (const block of blocks) {
    result.push(block);
    if (block.kind !== 'heading' || block.level !== 2) continue;
    const scene = bySection.get(block.text);
    if (!scene) throw new ArticleSourceError(articleFile, `main idea has no scene: ${block.text}`);
    stop += 1;
    if (scene.stop !== stop) {
      throw new ArticleSourceError(sceneFile, `${block.text} must be fixed route stop ${stop}`);
    }
    const beat = arc.rooms[stop - 1];
    if (beat.stop !== stop) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} beat ${stop} is out of route order`);
    }
    const artName = `${slug}-${String(stop).padStart(2, '0')}.webp`;
    const artFile = path.join(PUBLIC_ROOT, 'articles', 'scenes', seriesId, artName);
    try {
      await access(artFile);
    } catch {
      throw new ArticleSourceError(sceneFile, `${block.text} has no room illustration: ${artFile}`);
    }
    result.push({
      kind: 'scene',
      sectionId: block.id,
      stop,
      locus: `${seriesId}/${slug}/${String(stop).padStart(2, '0')}`,
      room: scene.room,
      setting: scene.setting,
      cast: scene.cast,
      ...(scene.supportCast
        ? { supportCast: scene.supportCast, interaction: scene.interaction }
        : {}),
      art: `${SCENE_URL_BASE}${seriesId}/${artName}`,
      action: scene.action,
      meaning: scene.meaning,
      probe: scene.probe,
      beat: beat.beat,
      connection: beat.connection,
    });
  }
  return result;
}

/**
 * A figure's intrinsic size, read from its SVG's `width`/`height` or, failing
 * those, its `viewBox`. The reader puts it on the `<img>`, so a lazy figure
 * holds its place before it loads instead of pushing the text down when it
 * does — which also kept `#section` links and the progress bar landing short.
 * Null when the file is missing or says nothing usable.
 */
export function svgSize(svg) {
  const tag = /<svg\b[^>]*>/.exec(svg)?.[0];
  if (!tag) return null;
  const length = (name) => Number(new RegExp(`\\s${name}="([\\d.]+)(?:px)?"`).exec(tag)?.[1]);
  let width = length('width');
  let height = length('height');
  if (!(width > 0 && height > 0)) {
    const box = /\sviewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(tag);
    width = Number(box?.[1]);
    height = Number(box?.[2]);
  }
  return width > 0 && height > 0 ? { width: Math.round(width), height: Math.round(height) } : null;
}

async function figureSize(src) {
  if (!src.startsWith(FIGURE_URL_BASE) || !src.endsWith('.svg')) return null;
  try {
    const name = src.slice(FIGURE_URL_BASE.length);
    return svgSize(await readFile(path.join(PUBLIC_ROOT, 'articles', 'figures', name), 'utf8'));
  } catch {
    return null;
  }
}

/** The blocks, with every figure that can say how big it is saying so. */
async function withFigureSizes(blocks) {
  return Promise.all(
    blocks.map(async (block) =>
      block.kind === 'figure' ? { ...block, ...(await figureSize(block.src)) } : block,
    ),
  );
}

/* ------------------------------------------------------------------ series */

async function readSeries(seriesId, arcs, visuals, usedArcs) {
  const dir = path.join(CONTENT_ROOT, seriesId);
  const manifestPath = path.join(dir, 'series.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const files = (await readdir(dir)).filter((name) => name.endsWith('.md')).sort();
  if (files.length === 0) throw new ArticleSourceError(dir, 'series has no articles');

  if (manifest.emblem && !EMBLEMS.has(manifest.emblem)) {
    throw new ArticleSourceError(
      manifestPath,
      `emblem must be one of ${[...EMBLEMS].join(', ')} — got ${manifest.emblem}`,
    );
  }

  const articles = [];
  for (const name of files) {
    const file = path.join(dir, name);
    const { data, body } = parseFrontMatter(await readFile(file, 'utf8'), file);
    const parsed = parseBody(body, file);
    const sources = parsed.sources;
    const slug = name.replace(/^\d+-/, '').replace(/\.md$/, '');
    // `/learn/articles/library` is the filterable index, so no article may take that slug.
    if (RESERVED_SLUGS.has(slug)) {
      throw new ArticleSourceError(file, `"${slug}" is a reserved articles path; rename the file`);
    }
    const arc = arcs[slug];
    if (!arc || arc.seriesId !== seriesId) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} needs an article arc in ${seriesId}`);
    }
    usedArcs.add(slug);
    const blocks = await withFigureSizes(
      await withScenes(parsed.blocks, dir, slug, seriesId, file, arc),
    );
    const sceneBlocks = blocks.filter((block) => block.kind === 'scene');
    const visual = visuals[slug];
    if (!visual) throw new ArticleSourceError(VISUALS_FILE, `${slug} needs a cover storyboard`);
    const leadStops = sceneBlocks.filter(
      (scene) => scene.cast === visual.lead || scene.supportCast === visual.lead,
    ).length;
    if (leadStops <= sceneBlocks.length / 2) {
      throw new ArticleSourceError(
        VISUALS_FILE,
        `${slug} lead must act in a majority of interior rooms`,
      );
    }
    if (visual.glimpses.some((stop) => stop > sceneBlocks.length)) {
      throw new ArticleSourceError(VISUALS_FILE, `${slug} cover previews a missing room stop`);
    }
    const coverName = `${slug}.webp`;
    try {
      await access(path.join(COVER_DIR, coverName));
    } catch {
      throw new ArticleSourceError(VISUALS_FILE, `${slug} has no illustrated main cover`);
    }
    if (arc.highlightStop > sceneBlocks.length) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} highlight stop is outside its route`);
    }
    const highlightedScene = sceneBlocks[arc.highlightStop - 1];
    const highlightedActor = `${highlightedScene.cast[0].toUpperCase()}${highlightedScene.cast.slice(1)}`;
    const highlightDescription =
      highlightedScene.interaction ?? `${highlightedActor} ${highlightedScene.action}`;
    const part = Number(data.part);
    if (!Number.isFinite(part))
      throw new ArticleSourceError(file, 'front matter needs a numeric `part`');
    if (!data.title) throw new ArticleSourceError(file, 'front matter needs a `title`');
    // The shelf filters on category and sorts on date, so neither may be a
    // silent empty string: a card that cannot be filtered is a card nobody
    // finds. The series supplies the fallback category, never the date.
    const category = data.category ?? manifest.category;
    if (!category)
      throw new ArticleSourceError(file, 'needs a `category`, or a default in series.json');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date ?? '')))
      throw new ArticleSourceError(file, 'front matter needs a `date` as YYYY-MM-DD');
    // Every article opens on a big illustrated header. It is not optional:
    // an article without one would be the only plain page on the shelf.
    const heroName = data.hero ? path.basename(String(data.hero)) : `${slug}.svg`;
    try {
      await access(path.join(HERO_DIR, heroName));
    } catch {
      throw new ArticleSourceError(
        file,
        `no header illustration at public/articles/heroes/${heroName}; add the SVG there, or name another file with a "hero" entry in the front matter`,
      );
    }
    if (!data.hero_alt)
      throw new ArticleSourceError(file, 'front matter needs a `hero_alt` describing the header');
    articles.push({
      slug,
      seriesId,
      part,
      title: data.title,
      dek: data.dek ?? '',
      question: arc.question,
      bigIdea: arc.bigIdea,
      cover: {
        src: `${COVER_URL_BASE}${coverName}`,
        alt: visual.alt,
        room: visual.room,
        probe: visual.probe,
        lead: visual.lead,
        support: visual.support,
        glimpses: visual.glimpses,
      },
      highlight: {
        src: highlightedScene.art,
        alt: `${highlightedScene.room}: ${highlightDescription}`,
        room: highlightedScene.room,
      },
      // Counted, not declared: a number typed into front matter goes stale the
      // first time the article is edited.
      readingMinutes: readingMinutes(blocks),
      sceneCount: blocks.filter((block) => block.kind === 'scene').length,
      category,
      date: data.date,
      tags: data.tags ?? [],
      video: youtubeId(data.video, file),
      hero: { src: `${HERO_URL_BASE}${heroName}`, alt: data.hero_alt },
      blocks,
      sources,
    });
  }
  articles.sort((left, right) => left.part - right.part);

  return {
    id: seriesId,
    title: manifest.title,
    tagline: manifest.tagline,
    description: manifest.description,
    accent: manifest.accent ?? 'mint',
    status: manifest.status ?? 'in-progress',
    plannedParts: manifest.plannedParts ?? articles.length,
    category: manifest.category ?? '',
    emblem: manifest.emblem ?? 'book',
    // Shelf order is editorial, not alphabetical: a series folder named
    // "build-the-palace" must not jump ahead of the series it continues.
    order: Number(manifest.order ?? Number.MAX_SAFE_INTEGER),
    articles,
  };
}

/* ------------------------------------------------------------------ emit */

const BANNER = `/**
 * Generated by scripts/article-studio/import-articles.mjs — do not edit by hand.
 * Source: content/articles/`;

function emitSeries(series) {
  const shipped = {
    ...series,
    articles: series.articles.map(({ blocks, sources, ...article }) => ({
      ...article,
      doc: articleBlocksToDoc(blocks, sources),
    })),
  };
  return `${BANNER}${series.id}/
 *
 * Run \`npm run articles:import\` after changing the Markdown.
 */
import type { ArticleSeries } from '../types';

const series: ArticleSeries = ${JSON.stringify(shipped, null, 2)};

export default series;
`;
}

const BODY_KEYS = new Set(['blocks', 'sources', 'doc']);

/**
 * The index is the shelf: every series with its cards, but no article bodies.
 * The public shell imports it on first paint to classify a URL and title a
 * page, so the prose itself stays in each series module and loads only when
 * a reader opens an article.
 */
function emitIndex(seriesList) {
  const shelf = seriesList.map(({ order: _order, ...series }) => ({
    ...series,
    articles: series.articles.map((article) =>
      Object.fromEntries(Object.entries(article).filter(([key]) => !BODY_KEYS.has(key))),
    ),
  }));
  const loaders = seriesList
    .map(
      ({ id }) =>
        `  ${JSON.stringify(id)}: () => import('./${id}').then((module) => module.default),`,
    )
    .join('\n');
  return `${BANNER}
 *
 * Every series folder under content/articles/ appears here in folder order.
 * Article bodies are not in this file: each loads with its series module.
 */
import type { ArticleSeries, ArticleShelfSeries } from '../types';

export const GENERATED_SHELF: readonly ArticleShelfSeries[] = ${JSON.stringify(shelf, null, 2)};

export const GENERATED_SERIES_LOADERS: Readonly<Record<string, () => Promise<ArticleSeries>>> = {
${loaders}
};
`;
}

/* ------------------------------------------------------------------- feed */

const xml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function articleUrl(slug) {
  return `${SITE_ORIGIN}/learn/articles/${encodeURIComponent(slug)}`;
}

/** RFC 822, which RSS requires; midnight UTC so the output never depends on the machine. */
const rfc822 = (date) => new Date(`${date}T00:00:00Z`).toUTCString();

function newestFirst(seriesList) {
  return seriesList
    .flatMap((series) => series.articles.map((article) => ({ article, series })))
    .sort(
      (left, right) =>
        right.article.date.localeCompare(left.article.date) ||
        left.article.slug.localeCompare(right.article.slug),
    );
}

/**
 * RSS 2.0, newest first. `lastBuildDate` is the newest article's date rather
 * than "now", so `--check` compares like with like and a rebuild with no new
 * writing produces no diff.
 */
export function emitFeed(seriesList) {
  const entries = newestFirst(seriesList);
  const newest = entries[0]?.article.date ?? '1970-01-01';
  const items = entries
    .map(({ article, series }) => {
      const link = xml(articleUrl(article.slug));
      return [
        '    <item>',
        `      <title>${xml(article.title)}</title>`,
        `      <link>${link}</link>`,
        `      <guid isPermaLink="true">${link}</guid>`,
        `      <pubDate>${rfc822(article.date)}</pubDate>`,
        `      <category>${xml(article.category)}</category>`,
        `      <category>${xml(series.title)}</category>`,
        `      <description>${xml(article.dek)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/article-studio/import-articles.mjs from content/articles/. Do not edit. -->
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>LinearBits · Articles Studio</title>
    <link>${xml(`${SITE_ORIGIN}/learn/articles`)}</link>
    <atom:link href="${SITE_ORIGIN}/articles/feed.xml" rel="self" type="application/rss+xml" />
    <description>How memory really works, how to build for it, and eighty years of machines running into the same problem.</description>
    <language>en</language>
    <lastBuildDate>${rfc822(newest)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

/* -------------------------------------------------------------------- run */

async function mergeDropInJsonMap(dirPath, target, label) {
  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const file = path.join(dirPath, entry.name);
    const parsed = JSON.parse(await readFile(file, 'utf8'));
    const slug = entry.name.replace(/\.json$/, '');
    const pairs =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.slug
        ? [[String(parsed.slug), parsed]]
        : parsed &&
            typeof parsed === 'object' &&
            !Array.isArray(parsed) &&
            !parsed.rooms &&
            !parsed.lead
          ? Object.entries(parsed)
          : [[slug, parsed]];
    for (const [entrySlug, payload] of pairs) {
      if (Object.prototype.hasOwnProperty.call(target, entrySlug)) {
        throw new ArticleSourceError(file, `duplicate ${label} definition for "${entrySlug}"`);
      }
      target[entrySlug] = payload;
    }
  }
}

export async function importArticles({ check = false } = {}) {
  const arcs = JSON.parse(await readFile(ARCS_FILE, 'utf8'));
  const visualSource = JSON.parse(await readFile(VISUALS_FILE, 'utf8'));
  if (
    visualSource?.style !== 'learn-memory-room-3d' ||
    !visualSource.articles ||
    typeof visualSource.articles !== 'object' ||
    Array.isArray(visualSource.articles)
  ) {
    throw new ArticleSourceError(
      VISUALS_FILE,
      'expected a Learn memory-room cover storyboard per article',
    );
  }
  const visuals = visualSource.articles;
  const seriesIds = (await readdir(CONTENT_ROOT, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name !== 'arcs' && entry.name !== 'visuals')
    .map((entry) => entry.name)
    .sort();
  await mergeDropInJsonMap(path.join(CONTENT_ROOT, 'arcs'), arcs, 'article arc');
  await mergeDropInJsonMap(path.join(CONTENT_ROOT, 'visuals'), visuals, 'cover storyboard');
  for (const id of seriesIds) {
    await mergeDropInJsonMap(path.join(CONTENT_ROOT, id, 'arcs'), arcs, 'article arc');
    await mergeDropInJsonMap(path.join(CONTENT_ROOT, id, 'visuals'), visuals, 'cover storyboard');
  }
  for (const [slug, visual] of Object.entries(visuals)) {
    if (!arcs[slug]) throw new ArticleSourceError(VISUALS_FILE, `${slug} has no article arc`);
    if (
      !SCENE_CAST.has(visual.lead) ||
      !Array.isArray(visual.support) ||
      visual.support.length !== 2 ||
      visual.support.some((actor) => !SCENE_CAST.has(actor)) ||
      new Set([visual.lead, ...visual.support]).size !== 3
    ) {
      throw new ArticleSourceError(VISUALS_FILE, `${slug} needs three distinct canonical actors`);
    }
    for (const field of ['room', 'motif', 'focalAction', 'probe', 'alt']) {
      const minimum = field === 'room' ? 3 : 20;
      if (typeof visual[field] !== 'string' || visual[field].trim().length < minimum) {
        throw new ArticleSourceError(VISUALS_FILE, `${slug} needs a specific ${field}`);
      }
    }
    if (
      !Array.isArray(visual.glimpses) ||
      visual.glimpses.length < 2 ||
      visual.glimpses.some((stop) => !Number.isInteger(stop) || stop < 1) ||
      new Set(visual.glimpses).size !== visual.glimpses.length
    ) {
      throw new ArticleSourceError(
        VISUALS_FILE,
        `${slug} must preview at least two distinct room stops`,
      );
    }
  }
  if (!arcs || typeof arcs !== 'object' || Array.isArray(arcs)) {
    throw new ArticleSourceError(ARCS_FILE, 'article arcs must be keyed by article slug');
  }
  for (const [slug, arc] of Object.entries(arcs)) {
    if (!arc || typeof arc !== 'object' || Array.isArray(arc)) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} arc must be an object`);
    }
    for (const field of ['question', 'bigIdea']) {
      if (typeof arc[field] !== 'string' || arc[field].trim().length < 40) {
        throw new ArticleSourceError(ARCS_FILE, `${slug} needs a specific ${field}`);
      }
    }
    if (!Number.isInteger(arc.highlightStop) || arc.highlightStop < 1) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} needs a valid highlight stop`);
    }
    if (!Array.isArray(arc.rooms) || arc.rooms.length === 0) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} needs connected room beats`);
    }
    const connections = new Set();
    for (const beat of arc.rooms) {
      if (
        !Number.isInteger(beat.stop) ||
        typeof beat.beat !== 'string' ||
        beat.beat.trim().length < 3 ||
        typeof beat.connection !== 'string' ||
        beat.connection.trim().length < 40 ||
        connections.has(beat.connection)
      ) {
        throw new ArticleSourceError(
          ARCS_FILE,
          `${slug} needs distinct, explained room connections`,
        );
      }
      connections.add(beat.connection);
    }
  }
  const written = [];
  const seriesList = [];
  const usedArcs = new Set();
  await mkdir(OUT_ROOT, { recursive: true });
  for (const id of seriesIds) seriesList.push(await readSeries(id, arcs, visuals, usedArcs));
  for (const slug of Object.keys(arcs)) {
    if (!usedArcs.has(slug)) {
      throw new ArticleSourceError(ARCS_FILE, `${slug} has no matching article`);
    }
  }
  seriesList.sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  for (const series of seriesList) {
    const { order: _order, ...emitted } = series;
    written.push(await put(path.join(OUT_ROOT, `${series.id}.ts`), emitSeries(emitted), check));
  }
  written.push(await put(path.join(OUT_ROOT, 'index.ts'), emitIndex(seriesList), check));
  await mkdir(path.dirname(FEED_FILE), { recursive: true });
  written.push(await put(FEED_FILE, emitFeed([]), check));

  const stale = written.filter((entry) => entry.stale);
  if (check && stale.length > 0) {
    throw new Error(
      `generated article files are out of date — run \`npm run articles:import\`:\n${stale
        .map((entry) => `  ${path.relative(LEARN_ROOT, entry.file)}`)
        .join('\n')}`,
    );
  }
  return { series: seriesIds.length, files: written.length, stale: stale.length };
}

/**
 * Writes one module, or reports whether it is stale.
 *
 * The output is written exactly as emitted, never through Prettier. It used to
 * be formatted "if Prettier could be resolved", which made the bytes depend on
 * the machine: the Docker build has neither Prettier nor the repo's config, so
 * `--check` saw every committed module as stale and failed each memory deploy.
 * The generated folder is in `.prettierignore` instead, so neither the
 * pre-commit hook nor a repo-wide format rewrites it behind the importer.
 */
async function put(file, contents, check) {
  const wanted = contents;
  let previous = null;
  try {
    previous = await readFile(file, 'utf8');
  } catch {
    previous = null;
  }
  const stale = previous !== wanted;
  if (!check && stale) await writeFile(file, wanted, 'utf8');
  return { file, stale };
}

if (import.meta.url === pathToHref(process.argv[1])) {
  const check = process.argv.includes('--check');
  importArticles({ check })
    .then((result) => {
      const verb = check ? 'checked' : 'wrote';
      console.log(`${verb} ${result.files} module(s) from ${result.series} series`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

function pathToHref(argvPath) {
  if (!argvPath) return '';
  return new URL(`file://${path.resolve(argvPath)}`).href;
}

/**
 * Social cards for every public problem statement page.
 *
 * Each `/learn/problems/{id}` statement shell used to share the site-wide
 * og-image.png, so a link to "Rotate array" previewed as the generic brand
 * card. This renders one 1200×630 JPEG per statement: the problem's own
 * memory-room painting (the `problem-extended` room the catalog publishes for
 * it) under a dark gradient with the title, difficulty and pattern.
 *
 *   build:  npm run build:og-problem-images     → public/og/problems/{id}.jpg
 *   check:  npm run check:og-problem-images     → fails when a card is missing
 *           or over budget; never touches the network
 *
 * Source paintings are fetched from the production catalog route and cached under
 * node_modules/.cache so a re-run only re-encodes. A painting that cannot be
 * fetched still gets a card — a brand-coloured plate with the same text — so
 * every statement shell carries an `og:image` of its own whatever the CDN
 * does. The committed JPEGs are the reviewed artefact: sharp's bytes are not
 * stable across libvips builds, so --check asserts presence and size, not
 * bytes, and a card is only re-rendered when it is absent or `--force` is set.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseArgs } from '../lib/generated.mjs';
import { PUBLIC_STATEMENTS } from '../lib/publicStatements.mts';
import {
  OG_PROBLEM_CARD_HEIGHT,
  OG_PROBLEM_CARD_WIDTH,
  ogProblemCardPath,
} from '../lib/ogProblemCards.mts';
import { PROBLEM_ROOM_SELECTION_POLICY } from '@linearbits/shared/assets/problem-room-selections';
import { CANONICAL_ORIGIN } from '@/lib/seo';

const here = dirname(fileURLToPath(import.meta.url));
const learnRoot = join(here, '..', '..');
/**
 * Paintings are read through the production origin's same-origin `/catalog/`
 * route — the path the app itself uses — rather than the bare asset host,
 * whose DNS has been seen pointing elsewhere. The digest check below is what
 * actually vouches for the bytes, whichever host served them.
 */
const CATALOG_ORIGIN = CANONICAL_ORIGIN;
const publicDir = join(learnRoot, 'public');
const cardsDir = join(publicDir, 'og', 'problems');
const cacheDir = join(learnRoot, 'node_modules', '.cache', 'og-problem-sources');

/**
 * Scrapers skip large previews and every byte here is committed: 150 KiB is
 * the ceiling per card, and the encoder steps quality down until a painting
 * fits rather than dropping the picture.
 */
const MAX_CARD_BYTES = 150 * 1024;
const QUALITY_LADDER = [78, 72, 66, 60, 54] as const;
const PAINTING_ROOM_ID = 'problem-extended';

const { check, force } = parseArgs(process.argv.slice(2), ['--check', '--force']);

const roomSelections = PROBLEM_ROOM_SELECTION_POLICY.selections;

type Painting = Readonly<{ assetKey: string; sha256: string }>;

/** The painting the catalog publishes for a problem, with the digest it was published under. */
function painting(itemId: string): Painting | null {
  const selection = roomSelections.find((entry) => entry.itemId === itemId);
  if (!selection) return null;
  const room =
    selection.publishedRooms.find((candidate) => candidate.roomId === PAINTING_ROOM_ID) ??
    selection.publishedRooms[0];
  return room ? { assetKey: room.assetKey, sha256: room.sha256 } : null;
}

type Card = Readonly<{
  itemId: string;
  title: string;
  difficulty: string | undefined;
  pattern: string | undefined;
}>;

const CARDS: readonly Card[] = PUBLIC_STATEMENTS.map(({ statement }) => ({
  itemId: statement.itemId,
  title: statement.title,
  difficulty: statement.difficulty,
  pattern: statement.course?.title,
}));

function cardFile(itemId: string): string {
  // ogProblemCardPath encodes for the URL; the file on disk keeps the raw id,
  // which the catalog restricts to URL-safe characters anyway.
  return join(cardsDir, `${itemId}.jpg`);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Greedy word wrap on a character budget. A 64px display face averages ~30
 * characters across the 1040px text column; three lines is the most the card
 * has room for, and a longer title is clipped with an ellipsis rather than
 * shrunk into illegibility.
 */
function wrapTitle(title: string): { lines: string[]; fontSize: number } {
  const words = title.trim().split(/\s+/);
  const attempt = (perLine: number, maxLines: number) => {
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= perLine || !current) current = next;
      else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length <= maxLines ? lines : null;
  };
  const large = attempt(28, 2);
  if (large) return { lines: large, fontSize: 68 };
  const medium = attempt(36, 3);
  if (medium) return { lines: medium, fontSize: 52 };
  const clipped = attempt(36, 99) ?? [title];
  const kept = clipped.slice(0, 3);
  kept[2] = `${kept[2]!.replace(/[\s.,;:]+$/, '').slice(0, 33)}…`;
  return { lines: kept, fontSize: 52 };
}

function overlaySvg(card: Card): Buffer {
  const { lines, fontSize } = wrapTitle(card.title);
  const eyebrow = [card.difficulty, card.pattern].filter(Boolean).join('  ·  ').toUpperCase();
  const lineHeight = Math.round(fontSize * 1.12);
  const titleBottom = OG_PROBLEM_CARD_HEIGHT - 92;
  const titleTop = titleBottom - lineHeight * (lines.length - 1);
  const titleText = lines
    .map(
      (line, index) =>
        `<text x="80" y="${titleTop + index * lineHeight}" class="title">${escapeXml(line)}</text>`,
    )
    .join('');
  const eyebrowY = titleTop - fontSize - 18;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OG_PROBLEM_CARD_WIDTH}" height="${OG_PROBLEM_CARD_HEIGHT}">
  <defs>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b0f1a" stop-opacity="0"/>
      <stop offset="0.42" stop-color="#0b0f1a" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#0b0f1a" stop-opacity="0.9"/>
    </linearGradient>
  </defs>
  <style>
    .title { font-family: 'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif; font-weight: 700; font-size: ${fontSize}px; fill: #ffffff; letter-spacing: -0.02em; }
    .eyebrow { font-family: 'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif; font-weight: 600; font-size: 26px; fill: #ffd166; letter-spacing: 0.12em; }
    .brand { font-family: 'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif; font-weight: 700; font-size: 28px; fill: #ffffff; letter-spacing: -0.01em; }
    .tag { font-family: 'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif; font-weight: 500; font-size: 22px; fill: rgba(255,255,255,0.82); }
  </style>
  <rect width="100%" height="100%" fill="url(#shade)"/>
  <rect x="0" y="0" width="100%" height="6" fill="#ffd166"/>
  <text x="80" y="70" class="brand">LinearBits</text>
  <text x="${OG_PROBLEM_CARD_WIDTH - 80}" y="70" text-anchor="end" class="tag">Free to read · memory rooms</text>
  ${eyebrow ? `<text x="80" y="${eyebrowY}" class="eyebrow">${escapeXml(eyebrow)}</text>` : ''}
  ${titleText}
</svg>`);
}

/** Brand plate used when the painting cannot be fetched. */
function fallbackPlate(): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OG_PROBLEM_CARD_WIDTH}" height="${OG_PROBLEM_CARD_HEIGHT}">
  <defs>
    <radialGradient id="g" cx="0.2" cy="0.1" r="1.1">
      <stop offset="0" stop-color="#2b3a67"/>
      <stop offset="1" stop-color="#0b0f1a"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
</svg>`);
}

/**
 * Fetches a painting and proves it is the one the catalog published: the
 * selection policy records each room's SHA-256, so bytes that do not match
 * are refused whatever the transport said about them.
 */
async function fetchPainting({ assetKey, sha256 }: Painting): Promise<Buffer | null> {
  mkdirSync(cacheDir, { recursive: true });
  const cached = join(cacheDir, assetKey.replace(/[^a-z0-9.]+/gi, '_'));
  if (existsSync(cached)) {
    const bytes = readFileSync(cached);
    if (createHash('sha256').update(bytes).digest('hex') === sha256) return bytes;
  }
  const url = `${CATALOG_ORIGIN}/catalog/${assetKey}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      console.warn(`  ! ${url} → ${response.status}; using the brand plate`);
      return null;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      console.warn(`  ! ${url} does not match its published digest; using the brand plate`);
      return null;
    }
    writeFileSync(cached, bytes);
    return bytes;
  } catch (error) {
    console.warn(`  ! ${url} failed (${(error as Error).message}); using the brand plate`);
    return null;
  }
}

async function renderCard(card: Card): Promise<number> {
  const source = painting(card.itemId);
  const bytes = source ? await fetchPainting(source) : null;
  const base = bytes
    ? sharp(bytes).resize(OG_PROBLEM_CARD_WIDTH, OG_PROBLEM_CARD_HEIGHT, {
        fit: 'cover',
        position: 'attention',
      })
    : sharp(fallbackPlate());
  const composed = await base
    .composite([{ input: overlaySvg(card), top: 0, left: 0 }])
    .toColourspace('srgb')
    .toBuffer();
  let encoded: Buffer | null = null;
  for (const quality of QUALITY_LADDER) {
    encoded = await sharp(composed)
      .jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' })
      .toBuffer();
    if (encoded.length <= MAX_CARD_BYTES) break;
  }
  if (!encoded || encoded.length > MAX_CARD_BYTES) {
    throw new Error(
      `${card.itemId}: card is ${Math.round((encoded?.length ?? 0) / 1024)} KiB at the lowest quality; limit is ${MAX_CARD_BYTES / 1024} KiB`,
    );
  }
  mkdirSync(cardsDir, { recursive: true });
  writeFileSync(cardFile(card.itemId), encoded);
  return encoded.length;
}

function runCheck(): void {
  const problems: string[] = [];
  const expected = new Set(CARDS.map((card) => `${card.itemId}.jpg`));
  for (const card of CARDS) {
    const file = cardFile(card.itemId);
    if (!existsSync(file)) {
      problems.push(`missing ${ogProblemCardPath(card.itemId)}`);
      continue;
    }
    const { size } = statSync(file);
    if (size > MAX_CARD_BYTES) {
      problems.push(
        `${ogProblemCardPath(card.itemId)} is ${Math.round(size / 1024)} KiB; limit is ${MAX_CARD_BYTES / 1024} KiB`,
      );
    }
  }
  if (existsSync(cardsDir)) {
    for (const name of readdirSync(cardsDir)) {
      if (!expected.has(name))
        problems.push(`stray public/og/problems/${name} has no statement page`);
    }
  }
  if (problems.length) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    console.error(
      'Run `npm run build:og-problem-images` (deletes nothing — remove strays by hand).',
    );
    process.exit(1);
  }
  console.log(`✓ ${CARDS.length} problem social cards present and within budget`);
}

async function runBuild(): Promise<void> {
  const requested = new Set(
    (process.env.OG_PROBLEM_ITEM_IDS ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const unknown = [...requested].filter((id) => !CARDS.some((card) => card.itemId === id));
  if (unknown.length) throw new Error(`Unknown problem card IDs: ${unknown.join(', ')}`);
  const cards = requested.size ? CARDS.filter((card) => requested.has(card.itemId)) : CARDS;
  let written = 0;
  let total = 0;
  for (const card of cards) {
    const file = cardFile(card.itemId);
    if (!force && existsSync(file)) {
      total += statSync(file).size;
      continue;
    }
    total += await renderCard(card);
    written += 1;
  }
  console.log(
    `✓ ${written} card(s) rendered, ${cards.length} selected (${(total / 1024 / 1024).toFixed(1)} MiB under public/og/problems)`,
  );
}

if (check) runCheck();
else await runBuild();

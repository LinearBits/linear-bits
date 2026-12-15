/**
 * Bakes the Memory Language cipher art from the asset workstation.
 *
 * Every entry of the public cipher (`/learn/memory-language`) — beacon, code
 * prop, setting, body state, modifier, tone, rug, climb — gets a hero crop,
 * a whole reference sheet, and smaller sheet variants for chapter cards:
 *
 *   public/assets/memory-language/cipher/<kind>/<id>.webp        the 4:3 hero
 *                                                                 crop a card shows
 *   public/assets/memory-language/cipher/<kind>/<id>-tile.webp   the small
 *                                                                 room sign crop
 *   public/assets/memory-language/cipher/<kind>/<id>-sheet.webp  the whole
 *                                                                 reference sheet
 *                                                                 the detail view
 *                                                                 opens
 *   public/assets/memory-language/cipher/<kind>/<id>-sheet-<width>.webp
 *                                                                 responsive card
 *
 * Sources are the workstation's rendered `sheet.png` reference sheets and the
 * per-problem `room.png` plates (`catalog/designed`), plus any
 * `public/…` image this app already ships (the quiz plates). Which region
 * of a sheet is the hero, and what it shows, is AUTHORED — one entry per cipher
 * key in `cipherArtCrops.json` next to the page — because a contact sheet has
 * no machine-readable "this is the object" box. The crop is normalised to 4:3
 * about its own centre and clamped to the source, so authors only need to box
 * the subject.
 *
 * The generated manifest (`src/content/_generated/memoryLanguageCipherArt.ts`)
 * is what the page imports: paths + alt text, keyed by `<kind>/<id>`. Its
 * `digest` covers the crop file and the source bytes, so `--check` catches a
 * re-rendered sheet or an edited crop; when workstation source art is absent
 * from a clean checkout, `--check` degrades to verifying that
 * every showcase key has art and every referenced file exists in `public/`.
 *
 *   npm run build-memory-language-cipher-art            bake everything
 *   npm run check-memory-language-cipher-art            CI / drift check
 *   vite-node scripts/generators/build-memory-language-cipher-art.mts -- --preview beacon/big-head --out /tmp/x.webp
 *   vite-node scripts/generators/build-memory-language-cipher-art.mts -- --preview-source assets/beacons/big-head/sheet.png --crop 470,60,440,330 --out /tmp/x.webp
 *   vite-node scripts/generators/build-memory-language-cipher-art.mts -- --only state/comparison-two-fronts
 *   vite-node scripts/generators/build-memory-language-cipher-art.mts -- --contact /tmp/contact   (review grids)
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// `sharp` is an `export =` module: the default import binds the callable
// only, so `sharp.OverlayOptions` was a namespace reference with no
// namespace behind it. The type comes in by name instead.
import sharp, { type OverlayOptions } from 'sharp';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { cipherArtKeysFor, type CipherArtKind } from '@/lib/memory/cipherArtKeys';
import {
  CIPHER_SHEET,
  CIPHER_THUMB,
  clampBox,
  fitCropToAspect,
  type Box,
} from '@/lib/memory/cipherArtGeometry';
import { memoryLanguagePath } from '../lib/memoryLanguage.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = resolve(HERE, '../..');
const CROPS_PATH = join(LEARN_ROOT, 'src', 'lib', 'memory', 'cipherArtCrops.json');
const OUT_TS = join(LEARN_ROOT, 'src', 'content', '_generated', 'memoryLanguageCipherArt.ts');
const PUBLIC_ROOT = join(LEARN_ROOT, 'public');
const PUBLIC_PREFIX = '/assets/memory-language/cipher';
const OUT_DIR = join(PUBLIC_ROOT, 'assets', 'memory-language', 'cipher');

/**
 * Where the asset workstation lives. Specs are in this repo at catalog/designed.
 */
const WORKSTATION_CANDIDATES = process.env.MEMORY_ROOM_WORKSTATION
  ? [process.env.MEMORY_ROOM_WORKSTATION]
  : [memoryLanguagePath('catalog', 'designed')];
const WORKSTATION =
  WORKSTATION_CANDIDATES.find((dir) => existsSync(dir)) ?? WORKSTATION_CANDIDATES[0]!;
const WORKSTATION_PRESENT = existsSync(WORKSTATION);

/** Render parameters — part of the digest, so changing one cannot leave stale output. */
const SHEET_PREVIEW_WIDTHS = [768, 1200] as const;
const TILE_WIDTH = 224;
const TILE_HEIGHT = 168;
const TILE_QUALITY = 76;
const RENDER_PARAMS = JSON.stringify({
  thumb: CIPHER_THUMB,
  tile: { width: TILE_WIDTH, height: TILE_HEIGHT, quality: TILE_QUALITY },
  sheet: CIPHER_SHEET,
  sheetPreviewWidths: SHEET_PREVIEW_WIDTHS,
  v: 4,
});

type CropEntry = {
  /**
   * Source image: workstation-relative, or `public/…` for an image that ships
   * with this app (the quiz plates).
   */
  source: string;
  /** `[left, top, width, height]` in source pixels around the hero subject. */
  crop: Box;
  /** What the thumbnail shows — read by screen readers and shown as a caption. */
  alt: string;
  /** Optional crop for the sheet image when the source is itself a contact strip. */
  sheetCrop?: Box;
};

type CropFile = Record<string, CropEntry>;

type ManifestEntry = {
  thumb: string;
  tile: string;
  sheet: string;
  alt: string;
  sheetWidth: number;
  sheetHeight: number;
  sheetSources: { src: string; width: number; height: number }[];
};

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string): string | undefined => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

function readCrops(): CropFile {
  return JSON.parse(readFileSync(CROPS_PATH, 'utf8')) as CropFile;
}

function requiredKeys(): { key: string; kind: CipherArtKind }[] {
  return cipherArtKeysFor(MEMORY_LANGUAGE_SHOWCASE);
}

function sha(parts: (string | Buffer)[]): string {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part);
  return hash.digest('hex').slice(0, 16);
}

function sourcePath(source: string): string {
  return source.startsWith('public/') ? join(LEARN_ROOT, source) : join(WORKSTATION, source);
}

function sourceExists(source: string): boolean {
  return source.startsWith('public/')
    ? existsSync(sourcePath(source))
    : WORKSTATION_PRESENT && existsSync(sourcePath(source));
}

function isBox(value: unknown): value is Box {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((n) => Number.isFinite(n)) &&
    (value[2] as number) > 0 &&
    (value[3] as number) > 0
  );
}

async function renderThumb(entry: CropEntry): Promise<Buffer> {
  const src = sharp(sourcePath(entry.source));
  const meta = await src.metadata();
  const region = fitCropToAspect(entry.crop, meta.width ?? 0, meta.height ?? 0);
  return src
    .extract(region)
    .resize({ width: CIPHER_THUMB.width, height: CIPHER_THUMB.height, fit: 'fill' })
    .webp({ quality: CIPHER_THUMB.quality, effort: 6 })
    .toBuffer();
}

async function renderSheet(
  entry: CropEntry,
  maxWidth: number = CIPHER_SHEET.maxWidth,
): Promise<{ data: Buffer; width: number; height: number }> {
  let src = sharp(sourcePath(entry.source));
  if (entry.sheetCrop) {
    const meta = await src.metadata();
    src = src.extract(clampBox(entry.sheetCrop, meta.width ?? 0, meta.height ?? 0));
  }
  const data = await src
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: CIPHER_SHEET.quality, effort: 6 })
    .toBuffer();
  const meta = await sharp(data).metadata();
  return { data, width: meta.width ?? 0, height: meta.height ?? 0 };
}

function outPaths(key: string) {
  const [kind, id] = key.split('/') as [string, string];
  return {
    thumbFile: join(OUT_DIR, kind, `${id}.webp`),
    tileFile: join(OUT_DIR, kind, `${id}-tile.webp`),
    sheetFile: join(OUT_DIR, kind, `${id}-sheet.webp`),
    thumbUrl: `${PUBLIC_PREFIX}/${kind}/${id}.webp`,
    tileUrl: `${PUBLIC_PREFIX}/${kind}/${id}-tile.webp`,
    sheetUrl: `${PUBLIC_PREFIX}/${kind}/${id}-sheet.webp`,
    sheetVariants: SHEET_PREVIEW_WIDTHS.map((width) => ({
      width,
      file: join(OUT_DIR, kind, `${id}-sheet-${width}.webp`),
      url: `${PUBLIC_PREFIX}/${kind}/${id}-sheet-${width}.webp`,
    })),
  };
}

function inputDigest(crops: CropFile): string {
  const sources = [...new Set(Object.values(crops).map((entry) => entry.source))].sort();
  const parts: (string | Buffer)[] = [RENDER_PARAMS, JSON.stringify(crops)];
  for (const source of sources) parts.push(source, readFileSync(sourcePath(source)));
  return sha(parts);
}

/** Shape problems in the crop file that need no image to find. */
function cropFileProblems(crops: CropFile): string[] {
  const problems: string[] = [];
  for (const [key, entry] of Object.entries(crops)) {
    if (!/^[a-z]+\/[a-z0-9-]+$/.test(key)) problems.push(`${key}: key is not <kind>/<id>`);
    if (!isBox(entry.crop)) problems.push(`${key}: crop must be [left, top, width, height]`);
    if (entry.sheetCrop !== undefined && !isBox(entry.sheetCrop))
      problems.push(`${key}: sheetCrop must be [left, top, width, height]`);
    if (typeof entry.alt !== 'string' || entry.alt.trim().length < 20)
      problems.push(`${key}: alt must describe the crop (≥ 20 characters)`);
    if (entry.alt && entry.alt.length > 160)
      problems.push(`${key}: alt longer than 160 characters`);
    if (typeof entry.source !== 'string' || !/\.(png|webp|jpe?g)$/i.test(entry.source))
      problems.push(`${key}: source must be an image path`);
  }
  return problems;
}

function renderManifest(entries: Record<string, ManifestEntry>, digest: string): string {
  const body = JSON.stringify(entries, null, 2);
  return [
    '// GENERATED by scripts/build-memory-language-cipher-art.mts — do not edit.',
    '// Source: catalog/designed sheets + src/lib/memory/cipherArtCrops.json',
    `// Digest: ${digest}`,
    '',
    'export interface MemoryLanguageCipherArtEntry {',
    '  /** 4:3 hero crop, 720×540, for large cards and detail views. */',
    '  thumb: string;',
    '  /** 4:3 crop, 224×168, for room signs. */',
    '  tile: string;',
    '  /** The whole reference sheet, for the detail view. */',
    '  sheet: string;',
    '  alt: string;',
    '  sheetWidth: number;',
    '  sheetHeight: number;',
    '  sheetSources: readonly { src: string; width: number; height: number }[];',
    '}',
    '',
    `export const MEMORY_LANGUAGE_CIPHER_ART_DIGEST = ${JSON.stringify(digest)};`,
    '',
    'export const MEMORY_LANGUAGE_CIPHER_ART: Readonly<Record<string, MemoryLanguageCipherArtEntry>> =',
    `  ${body.replace(/\n/g, '\n  ')};`,
    '',
  ].join('\n');
}

function readGeneratedDigest(): string | null {
  if (!existsSync(OUT_TS)) return null;
  const match = /^\/\/ Digest: ([0-9a-f]+)$/m.exec(readFileSync(OUT_TS, 'utf8'));
  return match?.[1] ?? null;
}

function missingKeys(crops: CropFile): string[] {
  return requiredKeys()
    .map((entry) => entry.key)
    .filter((key) => !crops[key]);
}

function unknownKeys(crops: CropFile): string[] {
  const known = new Set(requiredKeys().map((entry) => entry.key));
  return Object.keys(crops).filter((key) => !known.has(key));
}

async function buildAll(only?: string) {
  const crops = readCrops();
  if (only && !crops[only]) throw new Error(`no crop for ${only}`);
  const missing = missingKeys(crops);
  if (missing.length) {
    console.error(
      `cipher art: ${missing.length} cipher keys have no crop:\n  ${missing.join('\n  ')}`,
    );
    process.exit(1);
  }
  const unknown = unknownKeys(crops);
  if (unknown.length) {
    console.error(
      `cipher art: crops for keys the showcase does not have:\n  ${unknown.join('\n  ')}`,
    );
    process.exit(1);
  }
  const shape = cropFileProblems(crops);
  if (shape.length) {
    console.error(`cipher art: crop file problems:\n  ${shape.join('\n  ')}`);
    process.exit(1);
  }
  const absent = Object.entries(crops)
    .filter(([key, entry]) => (!only || key === only) && !sourceExists(entry.source))
    .map(([key, entry]) => `${key}: ${entry.source}`);
  if (absent.length) {
    console.error(`cipher art: sources not found:\n  ${absent.join('\n  ')}`);
    process.exit(1);
  }
  const manifest: Record<string, ManifestEntry> = only ? (readGeneratedManifest() ?? {}) : {};
  if (only && !manifest[only]) throw new Error(`generated manifest has no entry for ${only}`);
  const digest = only ? readGeneratedDigest() : null;
  if (only && !digest) throw new Error('generated manifest has no source digest');
  // Finish every render before replacing individual outputs; never delete
  // the existing art directory or unrelated files within it.
  const stage = mkdtempSync(`${OUT_DIR}.tmp-`);
  let bytes = 0;
  for (const key of Object.keys(crops).sort()) {
    if (only && key !== only) continue;
    const entry = crops[key]!;
    const paths = outPaths(key);
    const stagedThumb = paths.thumbFile.replace(OUT_DIR, stage);
    const stagedTile = paths.tileFile.replace(OUT_DIR, stage);
    const stagedSheet = paths.sheetFile.replace(OUT_DIR, stage);
    mkdirSync(dirname(stagedThumb), { recursive: true });
    const [thumb, sheet] = await Promise.all([renderThumb(entry), renderSheet(entry)]).catch(
      (error: unknown) => {
        rmSync(stage, { recursive: true, force: true });
        throw new Error(`${key}: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
    const tile = await sharp(thumb)
      .resize({ width: TILE_WIDTH, height: TILE_HEIGHT })
      .webp({ quality: TILE_QUALITY, effort: 6 })
      .toBuffer();
    writeFileSync(stagedThumb, thumb);
    writeFileSync(stagedTile, tile);
    writeFileSync(stagedSheet, sheet.data);
    bytes += thumb.length + tile.length + sheet.data.length;
    const variantPaths = paths.sheetVariants.filter(({ width }) => width < sheet.width);
    const variants = await Promise.all(
      variantPaths.map(({ width }) => renderSheet(entry, width)),
    ).catch((error: unknown) => {
      rmSync(stage, { recursive: true, force: true });
      throw new Error(`${key}: ${error instanceof Error ? error.message : String(error)}`);
    });
    for (const [index, variant] of variants.entries()) {
      const variantPath = variantPaths[index]!;
      writeFileSync(variantPath.file.replace(OUT_DIR, stage), variant.data);
      bytes += variant.data.length;
    }
    manifest[key] = {
      thumb: paths.thumbUrl,
      tile: paths.tileUrl,
      sheet: paths.sheetUrl,
      alt: entry.alt,
      sheetWidth: sheet.width,
      sheetHeight: sheet.height,
      sheetSources: [
        ...variants.map((variant, index) => ({
          src: variantPaths[index]!.url,
          width: variant.width,
          height: variant.height,
        })),
        { src: paths.sheetUrl, width: sheet.width, height: sheet.height },
      ],
    };
  }
  for (const key of only ? [only] : Object.keys(manifest)) {
    const paths = outPaths(key);
    mkdirSync(dirname(paths.thumbFile), { recursive: true });
    renameSync(paths.thumbFile.replace(OUT_DIR, stage), paths.thumbFile);
    renameSync(paths.tileFile.replace(OUT_DIR, stage), paths.tileFile);
    renameSync(paths.sheetFile.replace(OUT_DIR, stage), paths.sheetFile);
    for (const variantPath of paths.sheetVariants.filter(
      ({ width }) => width < manifest[key]!.sheetWidth,
    )) {
      renameSync(variantPath.file.replace(OUT_DIR, stage), variantPath.file);
    }
  }
  rmSync(stage, { recursive: true, force: true });
  writeFileSync(OUT_TS, renderManifest(manifest, digest ?? inputDigest(crops)));
  console.log(
    `cipher art: ${only ?? `${Object.keys(manifest).length} entries`}, ${(bytes / 1024 / 1024).toFixed(1)} MB → ${OUT_DIR}${only ? ' (full source digest unchanged)' : ''}`,
  );
}

async function preview(key: string, out: string) {
  const crops = readCrops();
  const entry = crops[key];
  if (!entry) throw new Error(`no crop for ${key}`);
  const thumb = await renderThumb(entry);
  writeFileSync(out, out.endsWith('.png') ? await sharp(thumb).png().toBuffer() : thumb);
  console.log(`wrote ${out}`);
}

/** Labelled review grids of every thumbnail, 12 per sheet. */
async function contactSheets(outDir: string) {
  const crops = readCrops();
  const keys = Object.keys(crops).sort();
  mkdirSync(outDir, { recursive: true });
  const cell = { w: 360, h: 270, pad: 12, label: 34 };
  const cols = 4;
  const perSheet = 12;
  for (let page = 0; page * perSheet < keys.length; page += 1) {
    const slice = keys.slice(page * perSheet, (page + 1) * perSheet);
    const rows = Math.ceil(slice.length / cols);
    const width = cols * (cell.w + cell.pad) + cell.pad;
    const height = rows * (cell.h + cell.label + cell.pad) + cell.pad;
    const composites: OverlayOptions[] = [];
    const labels: string[] = [];
    for (const [index, key] of slice.entries()) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const left = cell.pad + col * (cell.w + cell.pad);
      const top = cell.pad + row * (cell.h + cell.label + cell.pad);
      const thumb = await sharp(await renderThumb(crops[key]!))
        .resize({ width: cell.w, height: cell.h })
        .png()
        .toBuffer();
      composites.push({ input: thumb, left, top });
      labels.push(
        `<text x="${left + 6}" y="${top + cell.h + 22}" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#222">${index + 1 + page * perSheet}. ${key}</text>`,
      );
    }
    const overlay = Buffer.from(
      `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${labels.join('')}</svg>`,
    );
    const file = join(outDir, `contact-${String(page + 1).padStart(2, '0')}.png`);
    await sharp({ create: { width, height, channels: 3, background: '#f4f1ea' } })
      .composite([...composites, { input: overlay, left: 0, top: 0 }])
      .png()
      .toFile(file);
    console.log(`wrote ${file}`);
  }
}

/** The generated manifest's entries, read back without importing it. */
function readGeneratedManifest(): Record<string, ManifestEntry> | null {
  if (!existsSync(OUT_TS)) return null;
  const text = readFileSync(OUT_TS, 'utf8');
  const start = text.indexOf('=\n  {');
  const end = text.lastIndexOf('};');
  if (start < 0 || end < 0) return null;
  try {
    return JSON.parse(text.slice(start + 2, end + 1)) as Record<string, ManifestEntry>;
  } catch {
    return null;
  }
}

async function check() {
  const crops = readCrops();
  const problems: string[] = [...cropFileProblems(crops)];
  const missing = missingKeys(crops);
  if (missing.length)
    problems.push(`${missing.length} cipher keys have no crop: ${missing.join(', ')}`);
  const unknown = unknownKeys(crops);
  if (unknown.length) problems.push(`crops for unknown keys: ${unknown.join(', ')}`);
  if (!existsSync(OUT_TS)) problems.push(`${OUT_TS} is missing`);
  for (const key of Object.keys(crops)) {
    const paths = outPaths(key);
    for (const file of [paths.thumbFile, paths.tileFile, paths.sheetFile]) {
      if (!existsSync(file) || statSync(file).size === 0) problems.push(`missing ${file}`);
    }
  }
  // Crop-file ↔ manifest drift needs no images to detect: keys, paths, alt
  // text, and the sheet dimensions recorded against the baked file.
  const generated = readGeneratedManifest();
  if (!generated) {
    problems.push(`${OUT_TS} is unreadable`);
  } else {
    const cropKeys = Object.keys(crops).sort();
    const manifestKeys = Object.keys(generated).sort();
    if (JSON.stringify(cropKeys) !== JSON.stringify(manifestKeys)) {
      problems.push(
        'manifest keys differ from cipherArtCrops.json; run npm run build-memory-language-cipher-art',
      );
    }
    for (const key of cropKeys) {
      const entry = generated[key];
      const paths = outPaths(key);
      if (!entry) continue;
      if (entry.alt !== crops[key]!.alt)
        problems.push(`${key}: alt differs from cipherArtCrops.json`);
      if (
        entry.thumb !== paths.thumbUrl ||
        entry.tile !== paths.tileUrl ||
        entry.sheet !== paths.sheetUrl
      )
        problems.push(`${key}: manifest paths differ from the bake layout`);
      if (existsSync(paths.tileFile)) {
        const meta = await sharp(paths.tileFile).metadata();
        if (meta.width !== TILE_WIDTH || meta.height !== TILE_HEIGHT)
          problems.push(
            `${key}: tile is ${meta.width}×${meta.height}, expected ${TILE_WIDTH}×${TILE_HEIGHT}`,
          );
      }
      const expectedSources = [
        ...paths.sheetVariants
          .filter(({ width }) => width < entry.sheetWidth)
          .map(({ url }) => url),
        paths.sheetUrl,
      ];
      const sources = Array.isArray(entry.sheetSources) ? entry.sheetSources : [];
      if (JSON.stringify(sources.map(({ src }) => src)) !== JSON.stringify(expectedSources)) {
        problems.push(`${key}: responsive sheet sources differ from the bake layout`);
      }
      for (const url of expectedSources) {
        const file = join(PUBLIC_ROOT, url.slice(1));
        if (!existsSync(file) || statSync(file).size === 0) {
          problems.push(`missing ${file}`);
          continue;
        }
        const source = sources.find(({ src }) => src === url);
        if (!source) continue;
        const meta = await sharp(file).metadata();
        if (meta.width !== source.width || meta.height !== source.height) {
          problems.push(`${key}: ${url} dimensions differ from the manifest`);
        }
      }
      if (existsSync(paths.sheetFile)) {
        const meta = await sharp(paths.sheetFile).metadata();
        if (meta.width !== entry.sheetWidth || meta.height !== entry.sheetHeight)
          problems.push(
            `${key}: sheet is ${meta.width}×${meta.height}, manifest says ${entry.sheetWidth}×${entry.sheetHeight}`,
          );
      }
    }
  }
  const workstationSources = [...new Set(Object.values(crops).map(({ source }) => source))].filter(
    (source) => !source.startsWith('public/'),
  );
  const sourceArtPresent = workstationSources.some(sourceExists);
  if (!WORKSTATION_PRESENT || (!process.env.MEMORY_ROOM_WORKSTATION && !sourceArtPresent)) {
    if (process.env.MEMORY_ROOM_WORKSTATION) {
      problems.push(`MEMORY_ROOM_WORKSTATION is set but ${WORKSTATION} does not exist`);
    } else {
      console.log(
        `cipher art: workstation source art not found at ${WORKSTATION}; skipping the source digest.`,
      );
    }
  } else {
    const absentSources = [...new Set(Object.values(crops).map(({ source }) => source))].filter(
      (source) => !sourceExists(source),
    );
    if (absentSources.length) {
      problems.push(`source images missing: ${absentSources.join(', ')}`);
    } else {
      const expected = inputDigest(crops);
      const actual = readGeneratedDigest();
      if (actual !== expected) {
        problems.push(
          `generated manifest is stale (digest ${actual ?? 'none'} ≠ ${expected}); run npm run build-memory-language-cipher-art`,
        );
      }
    }
  }
  if (problems.length) {
    console.error(`cipher art: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`cipher art: ${Object.keys(crops).length} entries in sync.`);
}

async function main() {
  const previewKey = option('--preview');
  const previewSource = option('--preview-source');
  const contact = option('--contact');
  if (previewSource) {
    const out = option('--out');
    const crop = option('--crop');
    if (!out || !crop)
      throw new Error('--preview-source needs --crop l,t,w,h and --out <file.webp>');
    const box = crop.split(',').map(Number);
    if (!isBox(box)) throw new Error(`--crop must be four numbers l,t,w,h (got "${crop}")`);
    if (!sourceExists(previewSource))
      throw new Error(`source not found: ${sourcePath(previewSource)}`);
    const thumb = await renderThumb({ source: previewSource, crop: box, alt: '' });
    writeFileSync(out, out.endsWith('.png') ? await sharp(thumb).png().toBuffer() : thumb);
    console.log(`wrote ${out}`);
    return;
  }
  if (previewKey) {
    const out = option('--out');
    if (!out) throw new Error('--preview needs --out <file.webp|png>');
    await preview(previewKey, out);
    return;
  }
  if (contact) {
    await contactSheets(contact);
    return;
  }
  if (flag('--check')) {
    await check();
    return;
  }
  if (!WORKSTATION_PRESENT) {
    throw new Error(`asset workstation not found at ${WORKSTATION} (set MEMORY_ROOM_WORKSTATION)`);
  }
  await buildAll(option('--only'));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

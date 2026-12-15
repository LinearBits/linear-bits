/**
 * Downloads every web font the app uses into public/fonts so no page load
 * contacts Google Fonts (a visitor's IP reached fonts.googleapis.com and
 * fonts.gstatic.com before any consent choice).
 *
 * For each family spec — the base set, the Memory Language grammar serif, and
 * every theme preset's families from THEME_FONT_FAMILIES — it reads the Google
 * Fonts css2 stylesheet, keeps only the `latin` subset faces, saves their woff2
 * files under public/fonts/files/, and writes one same-origin stylesheet per
 * family (public/fonts/<family>.css) plus public/fonts/base.css for the faces
 * every page loads. Each family's licence (SIL OFL 1.1 for the base set) is
 * saved under public/fonts/licenses/, and public/fonts/manifest.json records
 * family → licence → files for the attributions page.
 *
 * This is a network fetch, so it is run by hand and its output committed:
 *   npm run fetch-self-hosted-fonts
 * Re-run it after adding a theme family (scripts/generate-themes.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseFontFamilySpecs, fontStylesheetHref } from '@/lib/runtime/externalFonts';
import { THEME_FONT_FAMILIES } from '@/styles/themes/catalog.generated';

const here = dirname(fileURLToPath(import.meta.url));
const fontsDir = join(here, '..', '..', 'public', 'fonts');
const filesDir = join(fontsDir, 'files');
const licensesDir = join(fontsDir, 'licenses');

/** The faces every page uses (lib/runtime/externalFonts.ts BASE_FONT_STYLESHEET). */
const BASE_SPECS = baseFontFamilySpecs();
/** The Memory Language field-grammar display serif. */
const GRAMMAR_SPECS = [
  'Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,600',
];

/** A desktop Chrome UA: css2 serves woff2 (and unicode-range subsets) only to modern browsers. */
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function familyOf(spec: string): string {
  return decodeURIComponent(spec.split(':')[0]!.replace(/\+/g, ' ')).trim();
}

function slugOf(spec: string): string {
  return fontStylesheetHref(spec)
    .replace(/^\/fonts\//, '')
    .replace(/\.css$/, '');
}

async function text(url: string): Promise<string | null> {
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

async function bytes(url: string): Promise<Buffer> {
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** google/fonts keeps each family under ofl/, apache/ or ufl/ with its licence file. */
async function licenceFor(family: string): Promise<{ kind: string; body: string }> {
  const dir = family.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [kind, file] of [
    ['ofl', 'OFL.txt'],
    ['apache', 'LICENSE.txt'],
    ['ufl', 'UFL.txt'],
  ] as const) {
    const body = await text(
      `https://raw.githubusercontent.com/google/fonts/main/${kind}/${dir}/${file}`,
    );
    if (body)
      return {
        kind:
          kind === 'ofl'
            ? 'SIL OFL 1.1'
            : kind === 'apache'
              ? 'Apache 2.0'
              : 'Ubuntu Font Licence 1.0',
        body,
      };
  }
  throw new Error(`No licence found for ${family} in google/fonts`);
}

type FamilyOutput = { family: string; licence: string; files: string[]; css: string };

async function fetchFamily(spec: string): Promise<FamilyOutput> {
  const family = familyOf(spec);
  const slug = slugOf(spec);
  const css = await text(`https://fonts.googleapis.com/css2?family=${spec}&display=swap`);
  if (!css) throw new Error(`Google Fonts has no family ${family}`);
  const faces = [...css.matchAll(/\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)].filter(
    ([, subset]) => subset === 'latin',
  );
  if (!faces.length) throw new Error(`${family}: no latin faces in the css2 response`);
  const saved = new Map<string, string>();
  const blocks: string[] = [];
  for (const [, , body] of faces) {
    const url = /url\((https:[^)]+\.woff2)\)/.exec(body!)?.[1];
    if (!url) throw new Error(`${family}: a latin face has no woff2 source`);
    const style = /font-style:\s*([a-z]+)/.exec(body!)?.[1] ?? 'normal';
    const weight = (/font-weight:\s*([0-9 ]+);/.exec(body!)?.[1] ?? '400')
      .trim()
      .replace(/\s+/g, '-');
    let name = saved.get(url);
    if (!name) {
      name = `${slug}-latin-${style}-${weight}.woff2`;
      writeFileSync(join(filesDir, name), await bytes(url));
      saved.set(url, name);
    }
    blocks.push(`@font-face {${body!.replace(url, `/fonts/files/${name}`)}}`);
  }
  const licence = await licenceFor(family);
  writeFileSync(join(licensesDir, `${slug}.txt`), licence.body);
  const header = `/* ${family} — latin subset, self-hosted. Licence: ${licence.kind} (licenses/${slug}.txt). Generated by scripts/generators/fetch-self-hosted-fonts.mts. */\n`;
  const out = `${blocks.join('\n')}\n`;
  writeFileSync(join(fontsDir, `${slug}.css`), header + out);
  return { family, licence: licence.kind, files: [...saved.values()], css: out };
}

mkdirSync(filesDir, { recursive: true });
mkdirSync(licensesDir, { recursive: true });

const specs = [
  ...new Set([...BASE_SPECS, ...GRAMMAR_SPECS, ...Object.values(THEME_FONT_FAMILIES).flat()]),
];
const bySlug = new Map<string, FamilyOutput>();
for (const spec of specs) {
  const slug = slugOf(spec);
  if (bySlug.has(slug)) continue;
  bySlug.set(slug, await fetchFamily(spec));
  console.log(`  ✓ ${bySlug.get(slug)!.family}`);
}

const base = BASE_SPECS.map((spec) => bySlug.get(slugOf(spec))!);
writeFileSync(
  join(fontsDir, 'base.css'),
  `/* Outfit, DM Sans and Space Mono — the faces every page uses. Self-hosted latin subset; licences in licenses/. Generated by scripts/generators/fetch-self-hosted-fonts.mts. */\n${base.map((entry) => entry.css).join('')}`,
);
writeFileSync(
  join(fontsDir, 'manifest.json'),
  `${JSON.stringify(
    Object.fromEntries(
      [...bySlug].map(([slug, entry]) => [
        slug,
        { family: entry.family, licence: entry.licence, files: entry.files },
      ]),
    ),
    null,
    2,
  )}\n`,
);
console.log(`✓ wrote ${bySlug.size} self-hosted font families to public/fonts`);

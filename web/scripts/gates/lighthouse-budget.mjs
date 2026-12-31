#!/usr/bin/env node
/**
 * Fast release-shell guard for metadata, PWA manifest, and key a11y patterns.
 * Real browser budgets run separately through Lighthouse CI.
 * Run: npm run check:release-shell
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const failures = [];
const fileCache = new Map();

function read(rel) {
  if (fileCache.has(rel)) return fileCache.get(rel);
  const path = join(root, rel);
  if (!existsSync(path)) {
    failures.push(`${rel}: missing`);
    fileCache.set(rel, '');
    return '';
  }
  const text = readFileSync(path, 'utf8');
  fileCache.set(rel, text);
  return text;
}

function requireMatch(rel, label, re) {
  const text = read(rel);
  if (!text) return;
  if (!re.test(text)) failures.push(`${rel}: ${label}`);
}

function forbidMatch(rel, label, re) {
  const text = read(rel);
  if (!text) return;
  if (re.test(text)) failures.push(`${rel}: ${label}`);
}

// --- HTML shell (SEO + a11y baseline) ---
requireMatch('index.html', 'missing lang attribute', /<html[^>]*\slang="/);
requireMatch('index.html', 'missing viewport meta', /name="viewport"/);
requireMatch('index.html', 'missing description meta', /name="description"/);
requireMatch('index.html', 'missing canonical URL', /rel="canonical"/);
requireMatch('index.html', 'missing Open Graph URL', /property="og:url"/);
requireMatch('index.html', 'incorrect LinearBits title', /<title>LinearBits\b/);
requireMatch('index.html', 'missing noscript fallback', /<noscript>/);
const homeBoot = /if \(bootRoute === 'home'\) \{([^}]+)\}/.exec(read('index.html'))?.[1];
const preloadedHero = homeBoot?.match(/pre\.href = '([^']+)'/)?.[1];
const bootImage = read('index.html').match(/<img[^>]+class="boot-room-preview"[^>]*>/)?.[0];
if (!preloadedHero || !homeBoot.includes('document.head.appendChild(pre)')) {
  failures.push('index.html: the Learn boot must request its hero only on the landing page');
} else if (
  !bootImage?.includes(`data-src="${preloadedHero}"`) ||
  !bootImage.includes('data-boot-preload')
) {
  failures.push('index.html: the Learn hero preload and boot image must share a source');
}
requireMatch(
  'vite.config.ts',
  'critical-route image preload is not consumed by a boot-shell image',
  /i\.className='boot-preload-img'/,
);
requireMatch(
  'vite.config.ts',
  'critical-route fetch preload is missing its immediate deadline-bound fetch',
  /if\(a==='fetch'\)\{const q=fetch\(h,\{credentials:'include',signal:AbortSignal\.timeout\(15e3\)\}\)/,
);
requireMatch(
  'vite.config.ts',
  'critical-route config fetch is not handed to the application',
  /globalThis\.__linearBitsConfigFetch__=q/,
);
requireMatch(
  'vite.config.ts',
  'non-landing identity fetch is missing its early rejection observer',
  /globalThis\.__linearBitsAuthMeFetch__=q;q\.catch\(\(\)=>\{\}\)/,
);
requireMatch('public/og-image.svg', 'social preview is not branded LinearBits', /LinearBits/);
// Twitter/X, LinkedIn, Slack and iMessage all drop SVG previews, so the tags must
// point at the PNG rendered by scripts/generators/build-og-image.mjs, not at the SVG source.
requireMatch(
  'index.html',
  'og:image must be the PNG, not the SVG',
  /property="og:image"[^>]*og-image\.png/,
);
requireMatch(
  'index.html',
  'twitter:image must be the PNG, not the SVG',
  /name="twitter:image"[^>]*og-image\.png/,
);
if (!existsSync(join(root, 'public/og-image.png'))) {
  failures.push('public/og-image.png: missing — run npm run build:og-image');
}

// --- consent ---
// GTM must never be injected unconditionally: src/lib/consent/consentStore.ts
// reads the decision through window.__lpConsent, and analytics fail closed if
// the bootstrap goes missing — but so does the banner's ability to grant.
requireMatch('index.html', 'consent bootstrap missing (window.__lpConsent)', /__lpConsent/);
requireMatch('index.html', 'consent must default to denied', /analytics_storage:\s*'denied'/);
if (/googletagmanager\.com\/(gtm|gtag)/.test(read('index.html').replace(/'\s*\+\s*GTM_ID/, ''))) {
  const html = read('index.html');
  // The only allowed reference is the src built inside the consent-gated loader.
  const unconditional = /<script[^>]*\ssrc="https:\/\/www\.googletagmanager\.com/.test(html);
  const noscriptFrame = /<noscript>[^]*googletagmanager\.com[^]*<\/noscript>/.test(html);
  if (unconditional || noscriptFrame) {
    failures.push('index.html: Google Tag Manager loads without consent');
  }
}

// --- robots.txt + sitemap ---
requireMatch('public/robots.txt', 'missing Sitemap directive', /^Sitemap:\s*https?:\/\//m);
requireMatch(
  'public/sitemap.xml',
  'missing urlset root element',
  /<urlset[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/,
);
requireMatch('public/sitemap.xml', 'missing homepage entry', /<loc>https:\/\/[^<]+\/<\/loc>/);

// --- well-known security contact + legacy browser icon ---
requireMatch(
  'public/.well-known/security.txt',
  'missing security contact',
  /^Contact:\s*(?:mailto:|https:\/\/)/m,
);
requireMatch(
  'public/.well-known/security.txt',
  'missing canonical production URL',
  /^Canonical:\s*https:\/\/linearbits\.com\/\.well-known\/security\.txt$/m,
);
requireMatch(
  'public/.well-known/security.txt',
  'missing expiry',
  /^Expires:\s*\d{4}-\d{2}-\d{2}T/m,
);
if (!existsSync(join(root, 'public/favicon.ico'))) {
  failures.push('public/favicon.ico: missing — legacy browsers request this path directly');
}

// --- PWA manifest ---
const manifestPath = 'public/manifest.webmanifest';
const manifestRaw = read(manifestPath);
if (manifestRaw) {
  try {
    const manifest = JSON.parse(manifestRaw);
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      failures.push(`${manifestPath}: root must be an object`);
    }
    if (typeof manifest.name !== 'string' || !manifest.name.trim()) {
      failures.push(`${manifestPath}: missing name`);
    } else if (manifest.name !== 'LinearBits') {
      failures.push(`${manifestPath}: name must be "LinearBits"`);
    }
    if (typeof manifest.short_name !== 'string' || !manifest.short_name.trim()) {
      failures.push(`${manifestPath}: missing short_name`);
    }
    if (typeof manifest.start_url !== 'string' || !manifest.start_url.trim()) {
      failures.push(`${manifestPath}: missing start_url`);
    }
    if (typeof manifest.display !== 'string' || !manifest.display.trim()) {
      failures.push(`${manifestPath}: missing display`);
    }
    if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      failures.push(`${manifestPath}: missing icons`);
    } else {
      for (const [index, icon] of manifest.icons.entries()) {
        if (!icon || typeof icon !== 'object' || Array.isArray(icon)) {
          failures.push(`${manifestPath}: icons[${index}] must be an object`);
          continue;
        }
        if (typeof icon.src !== 'string' || !icon.src.trim()) {
          failures.push(`${manifestPath}: icons[${index}] missing src`);
        }
        if (typeof icon.sizes !== 'string' || !icon.sizes.trim()) {
          failures.push(`${manifestPath}: icons[${index}] missing sizes`);
        }
        if (typeof icon.type !== 'string' || !icon.type.trim()) {
          failures.push(`${manifestPath}: icons[${index}] missing type`);
        }
      }
    }
  } catch {
    failures.push(`${manifestPath}: invalid JSON`);
  }
}

// --- Transport bar a11y (role + labelled controls) ---
requireMatch(
  'src/surfaces/collaboration/canvas/ui/TransportBarCore.tsx',
  'transport toolbar missing role="toolbar"',
  /role=["']toolbar["']|role:\s*['"]toolbar['"]/,
);
requireMatch(
  'src/surfaces/collaboration/canvas/ui/TransportBarCore.tsx',
  'play button missing aria-label',
  /aria-label=\{player\.isPlaying/,
);
requireMatch(
  'src/surfaces/collaboration/canvas/ui/TransportBarCore.tsx',
  'scrubber missing aria-label',
  /aria-label="Scrub timeline"/,
);

// --- Presentation hint is exposed to assistive tech ---
requireMatch(
  'src/shell/workspace/PresentationModeHint.tsx',
  'presentation hint missing role="status"',
  /role="status"/,
);

// --- Shiki is lazy-loaded (puzzle tray only) — must not ship in main entry chunk ---
// The highlighter may be built from `shiki/bundle/web` or from the fine-grained
// `shiki/core` API (which avoids the oniguruma WASM engine); what matters for the
// budget is that whichever entry is used is reached through a dynamic import and
// never pulled in statically.
requireMatch(
  'src/lib/editor/shikiSnippet.tsx',
  'Shiki must use dynamic import for bundle budget',
  /import\(\s*['"]shiki\/(?:bundle\/web|core)['"]\s*\)/,
);
forbidMatch(
  'src/lib/editor/shikiSnippet.tsx',
  'Shiki must not be imported statically (value import pulls it into the entry chunk)',
  /^\s*import\s+(?!type\b)[^;\n]*\bfrom\s+['"]shiki(?:\/|['"])/m,
);
requireMatch(
  'src/lib/editor/shikiSnippet.tsx',
  'Shiki languages must load on demand',
  /@shikijs\/langs\//,
);

// --- Hocuspocus provider is lazy-loaded (collab sessions only) ---
requireMatch(
  'src/surfaces/collaboration/collab/yjs/useYjsCanvasCollab.ts',
  'Hocuspocus must use dynamic import for bundle budget',
  /import\(\s*['"]@hocuspocus\/provider['"]\s*\)/,
);

const LIGHTHOUSE_BUDGET = {
  performance: 0.89,
  accessibility: 0.95,
  'best-practices': 0.95,
  seo: 0.95,
};

if (failures.length) {
  console.error('check:release-shell: failures:\n');
  for (const f of failures) console.error(`  ${f}`);
  console.error('\nManual budget targets:', LIGHTHOUSE_BUDGET);
  process.exit(1);
}

console.log('check:release-shell: ok');
console.log('  Lighthouse CI targets:', JSON.stringify(LIGHTHOUSE_BUDGET));

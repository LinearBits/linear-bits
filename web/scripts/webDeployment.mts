import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import {
  CANONICAL_ORIGIN,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  OG_IMAGE_ALT,
  OG_IMAGE_PATH,
  PLATFORM_DESCRIPTION,
  PLATFORM_TITLE,
  SITE_NAME,
  SITE_TAGLINE,
  deploymentCopy,
  deploymentShareImageAlt,
  deploymentTitle,
  siteOperator,
} from '../src/lib/seo/site.ts';
import { seoGraph, type JsonLdGraph } from '../src/lib/seo/structuredData.ts';

type Env = Record<string, string | undefined>;

export function publicBuildOrigin(value: string | undefined, fallback: string): string {
  if (!value?.trim()) return fallback;
  const url = URL.parse(value.trim());
  if (
    !url ||
    (url.protocol !== 'https:' && url.protocol !== 'http:') ||
    !/^(?:[a-z0-9.-]+|\[[a-f0-9:.]+\])$/i.test(url.hostname) ||
    url.username ||
    url.password ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error('VITE_PUBLIC_APP_URL must be an HTTP(S) origin.');
  }
  return url.origin;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function renderDeploymentHead(html: string, origin: string, env: Env): string {
  const reference = origin === CANONICAL_ORIGIN;
  const operator = siteOperator(origin, env.VITE_PUBLIC_OPERATOR);
  const {
    authorName,
    productName,
    tagline,
    description,
    icon192Path,
    icon512Path,
    shareImagePath,
  } = operator;
  const disabled = env.VITE_DISABLE_EXTERNAL_ANALYTICS === '1';
  const containerId = env.VITE_GTM_CONTAINER_ID?.trim() || (reference ? 'GTM-TLLQ6NR3' : '');
  const verification =
    env.VITE_GOOGLE_SITE_VERIFICATION?.trim() ||
    (reference ? 'QXnZDUNZu_fKlrXfprXLMG7lQLfnjKNmiNI0axc3a-4' : '');
  if (containerId && !/^GTM-[A-Z0-9]+$/.test(containerId)) {
    throw new Error('VITE_GTM_CONTAINER_ID must be a Google Tag Manager container ID.');
  }
  if (verification && !/^[A-Za-z0-9_-]+$/.test(verification)) {
    throw new Error('VITE_GOOGLE_SITE_VERIFICATION must be the verification token.');
  }

  let branded = html;
  if (productName || tagline || description) {
    // The platform head is what index.html carries for '/'. It starts with
    // SITE_NAME, so it must come first in the alternation.
    const replacements = new Map([
      [PLATFORM_TITLE, deploymentTitle(PLATFORM_TITLE, operator)],
      [PLATFORM_DESCRIPTION, deploymentCopy(PLATFORM_DESCRIPTION, operator)],
      [DEFAULT_TITLE, deploymentTitle(DEFAULT_TITLE, operator)],
      [OG_IMAGE_ALT, deploymentShareImageAlt(operator)],
      [DEFAULT_DESCRIPTION, deploymentCopy(DEFAULT_DESCRIPTION, operator)],
      [SITE_NAME, productName ?? SITE_NAME],
      [SITE_TAGLINE, tagline ?? SITE_TAGLINE],
    ]);
    const alternatives = Array.from(replacements.keys(), (part) =>
      escapeRegExp(part).replaceAll(' ', '\\s+'),
    );
    const pattern = new RegExp(alternatives.join('|'), 'g');
    branded = branded.replace(pattern, (match) =>
      escapeHtml(replacements.get(match.replace(/\s+/g, ' ')) ?? match),
    );
  }
  if (icon192Path) {
    branded = branded
      .replace(/^ {2}<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg" \/>\r?\n/m, '')
      .replace('sizes="32x32" href="/assets/favicon.png"', `sizes="192x192" href="${icon192Path}"`)
      .replace('href="/apple-touch-icon.png"', () => `href="${icon192Path}"`);
  }
  if (icon512Path) {
    branded = branded.replace('href="/assets/apple-touch-icon.png"', () => `href="${icon512Path}"`);
  }
  if (shareImagePath) {
    branded = branded.replaceAll(
      `__LINEAR_LEARN_PUBLIC_URL__${OG_IMAGE_PATH}`,
      () => `__LINEAR_LEARN_PUBLIC_URL__${shareImagePath}`,
    );
  }
  return branded
    .replace(/^ {2}<meta name="author" content="[^"]*" \/>\r?\n/m, () =>
      authorName ? `  <meta name="author" content="${escapeHtml(authorName)}" />\n` : '',
    )
    .replaceAll('__LINEAR_LEARN_PUBLIC_URL__', () => origin)
    .replace('__LINEAR_LEARN_GTM_ORIGIN__', () => JSON.stringify(origin))
    .replace('__LINEAR_LEARN_GTM_ID__', () => (disabled ? '' : containerId))
    .replace('<!--__LINEAR_LEARN_GOOGLE_VERIFICATION__-->', () =>
      verification ? `<meta name="google-site-verification" content="${verification}" />` : '',
    );
}

const SEO_ASSETS = [
  'robots.txt',
  'sitemap.xml',
  'articles/feed.xml',
  'llms.txt',
  'llms-full.txt',
  'manifest.webmanifest',
  'seo-route-shells.json',
  '.well-known/security.txt',
];

const DYNAMIC_OPERATOR_PAGES = new Set([
  '/about',
  '/help',
  '/terms',
  '/privacy',
  '/pages/cookies',
  '/pages/refunds',
  '/pages/subprocessors',
]);

export function deploymentSeoAssets(publicDir: string, origin: string, setting?: string): Plugin {
  const operator = siteOperator(origin, setting);
  const { productName, description, icon192Path, icon512Path } = operator;
  const reference = origin === CANONICAL_ORIGIN && !setting?.trim();
  for (const assetPath of [operator.logoPath, icon192Path, icon512Path, operator.shareImagePath]) {
    if (assetPath && !statSync(join(publicDir, assetPath), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(
        `VITE_PUBLIC_OPERATOR image is missing from the Learn public directory: ${assetPath}`,
      );
    }
  }
  return {
    name: 'linear-learn-deployment-seo',
    apply: 'build',
    generateBundle() {
      if (reference) return;
      for (const fileName of SEO_ASSETS) {
        let source = readFileSync(join(publicDir, fileName), 'utf8').replaceAll(
          `${CANONICAL_ORIGIN}/`,
          () => `${origin}/`,
        );
        if (productName && (fileName === 'llms.txt' || fileName === 'llms-full.txt')) {
          source = source.replaceAll(SITE_NAME, () => productName);
        }
        if (productName && fileName === 'articles/feed.xml') {
          source = source.replace(
            '<title>Linear Learn · Articles Studio</title>',
            () => `<title>${escapeHtml(productName)} · Articles Studio</title>`,
          );
        }
        if (fileName === 'seo-route-shells.json') {
          const routes = JSON.parse(source) as Record<
            string,
            {
              title: string;
              description?: string;
              imageAlt?: string;
              html?: string;
              jsonLd?: string;
            }
          >;
          for (const [route, shell] of Object.entries(routes)) {
            if (DYNAMIC_OPERATOR_PAGES.has(route)) delete shell.html;
            shell.title = deploymentTitle(shell.title, operator);
            if (shell.description) shell.description = deploymentCopy(shell.description, operator);
            if (shell.imageAlt) shell.imageAlt = deploymentCopy(shell.imageAlt, operator);
            if (!shell.jsonLd) continue;
            const graph = JSON.parse(shell.jsonLd) as JsonLdGraph;
            const routeNodes = graph['@graph'].filter((node) => {
              const id = node['@id'];
              return id !== `${origin}/#organization` && id !== `${origin}/#website`;
            });
            shell.jsonLd = JSON.stringify(seoGraph(origin, routeNodes, operator));
          }
          source = `${JSON.stringify(routes, null, 2)}\n`;
        }
        if (fileName === 'manifest.webmanifest') {
          type Icon = { src: string; sizes: string; purpose?: string };
          const manifest = JSON.parse(source) as {
            name: string;
            short_name: string;
            description: string;
            icons: Icon[];
            shortcuts: { icons: Icon[] }[];
          };
          if (productName) manifest.name = manifest.short_name = productName;
          if (description) manifest.description = description;
          const brandIcon = (icon: Icon) => ({
            ...icon,
            src: (icon.sizes === '192x192' ? icon192Path : icon512Path) ?? icon.src,
          });
          manifest.icons = manifest.icons.map(brandIcon);
          for (const shortcut of manifest.shortcuts) shortcut.icons = shortcut.icons.map(brandIcon);
          source = `${JSON.stringify(manifest, null, 2)}\n`;
        }
        if (fileName === '.well-known/security.txt') {
          const contact = operator.securityEmail
            ? `mailto:${operator.securityEmail}`
            : `${origin}/help`;
          source = source.replace(/^Contact:.*$/m, () => `Contact: ${contact}`);
        }
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

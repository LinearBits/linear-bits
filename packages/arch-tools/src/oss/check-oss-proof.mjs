import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

export const REQUIRED_OSS_FILES = [
  'LICENSE',
  'ATTRIBUTIONS.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  '.github/CODEOWNERS',
  'docs/EXTENDING.md',
  'docs/README.md',
];

export const LOCAL_SCRATCH_PATHS = new Set([
  '.local',
  'Claude outputs',
  'agent-queue',
  'output',
  'ml/data/datasets/education-gold/export.jsonl',
  'ml/data/datasets/skills-gold/export.jsonl',
  'ml/data/datasets/news-sentiment/labels.jsonl',
  'ml/data/datasets/resume-sections/labels.jsonl',
]);

export const EXCLUDED_EXPORT_PATHS = [
  '.mailmap',
  '.railway',
  '.railwayignore',
  'ml/.railwayignore',
  '.local',
  'Claude outputs',
  'agent-queue',
  'output',
  'backend/cmd/server/railway_contract_test.go',
  'backend/private',
  'docs/ACQUISITION.md',
  'docs/LAUNCH_STATE.md',
  'docs/MAINTAINERS.md',
  'docs/MONETIZATION_PLAYBOOK.md',
  'docs/ONBOARDING.md',
  'linear-services/piston/scripts/railway-deploy.sh',
  'scripts/assets-remote-proof.mjs',
  'scripts/assets-remote-proof.test.mjs',
  'scripts/check-launch-state.mjs',
  'scripts/check-launch-state.test.mjs',
  'scripts/google-analytics-auth.sh',
  'scripts/railway-deploy.test.mjs',
  'scripts/ship.sh',
  'scripts/stage-app-context.sh',
  'scripts/stage-app-context.test.mjs',
  'web/public/downloads/memory-language-book.pdf',
  'web/public/downloads/memory-language-book.json',
  'web/public/downloads/memory-language-book-cover.webp',
  'web/public/downloads/memory-language-diagrams',
  'web/public/assets/memory-scene-previews',
  'web/public/assets/memory-language/cipher-sources',
  'web/public/assets/memory-language/book-problems',
  'web/scripts/data/company-interviews/snapshot.json',
  'web/scripts/data/company-interviews/coverage.json',
  'web/src/content/companyInterviews.data.json',
  'ml/data/datasets/education-gold/export.jsonl',
  'ml/data/datasets/skills-gold/export.jsonl',
  'ml/data/datasets/news-sentiment/labels.jsonl',
  'ml/data/datasets/resume-sections/labels.jsonl',
];

export const DEFAULT_SOURCE_CODE_ROOTS = [
  'web/src',
  'packages/sdk/src',
  'packages/anim-runtime/src',
  'packages/anim-animations/src',
  'backend/cmd',
  'backend/internal',
  'linear-services/hocuspocus',
];

export const DEFAULT_EXTRA_SECRET_SCAN_ROOTS = ['backend/db', '.github/workflows', 'ml'];

/**
 * Roots swept, tests included, for maintainer-personal identifiers and private
 * infrastructure references that must not ship in a public tree: personal
 * hosts and addresses, Cloudflare account IDs, and Railway service origins in
 * deploy configuration and maintainer scripts.
 */
export const DEFAULT_PERSONAL_SCAN_ROOTS = [
  'backend',
  'docs',
  'linear-services',
  'packages',
  'scripts',
  'web/scripts',
  'web/src',
  '.github',
];

/** Files allowed to name what the sweep looks for (the patterns themselves). */
export const DEFAULT_PERSONAL_SCAN_ALLOWLIST = new Set([
  'packages/arch-tools/src/oss/check-oss-proof.mjs',
]);

const PERSONAL_IDENTIFIER_RE = /ahmed-amer-samir|ahmed\.amer\.samir|ahmeds-macbook/i;
const CLOUDFLARE_ACCOUNT_ID_RE = /^\s*account_id\s*=\s*["'][0-9a-f]{32}["']/m;
const RAILWAY_HOST_RE = /[a-z0-9-]+\.up\.railway\.app/i;

const TEXT_EXTS = new Set([
  '.cjs',
  '.css',
  '.env',
  '.example',
  '.go',
  '.html',
  '.js',
  '.json',
  '.jsonc',
  '.jsx',
  '.md',
  '.mdx',
  '.mjs',
  '.mts',
  '.py',
  '.sh',
  '.sql',
  '.toml',
  '.ts',
  '.tsx',
  '.txt',
  '.yaml',
  '.yml',
]);

function isWranglerConfig(relPath) {
  return /(^|\/)wrangler\.(?:toml|jsonc?)$/.test(relPath);
}

function isMaintainerScript(relPath) {
  return relPath.startsWith('web/scripts/') && !isTestFile(relPath);
}

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  '.local',
  'coverage',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__',
]);

const CODE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.go', '.py']);

const SECRET_PATTERNS = [
  { name: 'private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'live Stripe secret key', re: /\b[sr]k_live_[0-9a-zA-Z]{16,}\b/ },
  {
    name: 'GitHub personal access token',
    re: /\b(?:gh[po]_[0-9a-zA-Z]{20,}|github_pat_[0-9a-zA-Z_]{20,})\b/,
  },
  { name: 'AWS access key ID', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Slack API token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
];

export const DEFAULT_REFERENCE_RAILWAY_ALLOWLIST = new Set([
  'packages/shared/src/api/config.ts',
  'packages/shared/src/api/referenceHosts.ts',
]);

function isTestFile(relPath) {
  return (
    relPath.includes('.test.') ||
    relPath.includes('.spec.') ||
    relPath.endsWith('_test.go') ||
    relPath.includes('/__fixtures__/') ||
    relPath.includes('testSupport') ||
    relPath.includes('/testdata/')
  );
}

function walkDir(root, dir, visitor) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    const rel = relative(root, full).replace(/\\/g, '/');
    visitor(full, rel, entry);
    if (entry.isDirectory()) walkDir(root, full, visitor);
  }
}

export function checkOssProof(
  root,
  {
    sourceExport = false,
    assertPublicReportMigrations,
    requiredFiles = REQUIRED_OSS_FILES,
    excludedPaths = EXCLUDED_EXPORT_PATHS,
    sourceRoots = DEFAULT_SOURCE_CODE_ROOTS,
    extraSecretRoots = DEFAULT_EXTRA_SECRET_SCAN_ROOTS,
    referenceRailwayAllowlist = DEFAULT_REFERENCE_RAILWAY_ALLOWLIST,
    personalScanRoots = DEFAULT_PERSONAL_SCAN_ROOTS,
    personalScanAllowlist = DEFAULT_PERSONAL_SCAN_ALLOWLIST,
  } = {},
) {
  const errors = [];

  for (const required of requiredFiles) {
    if (!existsSync(join(root, required))) {
      errors.push(`missing required open-source file: ${required}`);
    }
  }

  for (const forbidden of excludedPaths) {
    if (!sourceExport && LOCAL_SCRATCH_PATHS.has(forbidden)) continue;
    if (existsSync(join(root, forbidden))) {
      const scope = sourceExport ? 'source export' : 'public repository workspace';
      errors.push(`excluded maintainer/private path present in ${scope}: ${forbidden}`);
    }
  }

  if (sourceExport) {
    if (assertPublicReportMigrations) {
      try {
        assertPublicReportMigrations(root);
      } catch (error) {
        errors.push(error.message);
      }
    }

    walkDir(root, root, (_full, rel, entry) => {
      if (entry.isDirectory()) return;
      const base = entry.name;
      if (
        base === '.DS_Store' ||
        (/^\.env(?:\.|$)/i.test(base) && !/\.(?:example|sample|template)$/i.test(base)) ||
        /\.pem$|\.key$/i.test(base)
      ) {
        if (!rel.includes('/testdata/')) {
          errors.push(`sensitive or local-only file present in source export: ${rel}`);
        }
      }
    });
  }

  for (const subRoot of sourceRoots) {
    const absSubRoot = join(root, subRoot);
    if (!existsSync(absSubRoot)) continue;
    walkDir(root, absSubRoot, (full, rel, entry) => {
      if (!entry.isFile()) return;
      const ext = rel.slice(rel.lastIndexOf('.'));
      if (!CODE_EXTS.has(ext) || isTestFile(rel)) return;
      if (statSync(full).size > 512 * 1024) return;
      const text = readFileSync(full, 'utf8');

      for (const secret of SECRET_PATTERNS) {
        if (secret.re.test(text)) errors.push(`${rel}: potential ${secret.name} detected`);
      }

      if (
        /adminEmailAllowed\([^)]*['"]linearbits\.com['"]/.test(text) ||
        /endsWith\(['"]@linearbits\.com['"]\)/.test(text)
      ) {
        errors.push(
          `${rel}: hardcoded @linearbits.com admin check (use adminEmailAllowedForProfile or PLATFORM_ADMIN_DOMAIN)`,
        );
      }

      if (/ahmed-amer-samir|ahmed\.amer\.samir|ahmed-abdelmaaboud/i.test(text)) {
        errors.push(`${rel}: personal maintainer identifier present in runtime source`);
      }

      if (
        (rel === 'web/src/content/publicProblemPreviewAssets.ts' ||
          rel === 'web/src/content/_generated/publicProblemPreviews.ts') &&
        /https:\/\/assets\.linearbits\.com/.test(text)
      ) {
        errors.push(
          `${rel}: hardcoded https://assets.linearbits.com URL (use relative /catalog/ paths)`,
        );
      }

      if (!referenceRailwayAllowlist.has(rel) && /[a-z0-9-]+\.up\.railway\.app/i.test(text)) {
        errors.push(`${rel}: hardcoded *.up.railway.app host URL (use env configuration)`);
      }
    });
  }

  for (const extraRoot of extraSecretRoots) {
    const absRoot = join(root, extraRoot);
    if (!existsSync(absRoot)) continue;
    walkDir(root, absRoot, (full, rel, entry) => {
      if (!entry.isFile() || isTestFile(rel)) return;
      if (statSync(full).size > 1024 * 1024) return;
      const text = readFileSync(full, 'utf8');

      for (const secret of SECRET_PATTERNS) {
        if (secret.re.test(text)) errors.push(`${rel}: potential ${secret.name} detected`);
      }

      if (rel.startsWith('.github/workflows/') && (rel.endsWith('.yml') || rel.endsWith('.yaml'))) {
        if (/pull_request_target/.test(text) && /actions\/checkout/.test(text)) {
          errors.push(
            `${rel}: unsafe pull_request_target workflow uses actions/checkout (fork PR security risk)`,
          );
        }
      }

      if (/^backend\/db\/seeds\/.*seed.*\.sql$/i.test(rel)) {
        for (const match of text.matchAll(
          /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
        )) {
          const domain = match[1].toLowerCase();
          if (
            domain !== 'example.com' &&
            domain !== 'example.org' &&
            domain !== 'example.net' &&
            !domain.endsWith('.example') &&
            !domain.endsWith('.test')
          ) {
            errors.push(`${rel}: non-synthetic email domain "${domain}" in seed fixture`);
          }
        }
      }
    });
  }

  const personalSeen = new Set();
  for (const scanRoot of personalScanRoots) {
    const absRoot = join(root, scanRoot);
    if (!existsSync(absRoot)) continue;
    walkDir(root, absRoot, (full, rel, entry) => {
      if (!entry.isFile() || personalSeen.has(rel) || personalScanAllowlist.has(rel)) return;
      // Local env files are ignored and never exported; their example files are scanned.
      if (/^\.env(?:\..+)?$/.test(entry.name) && !entry.name.endsWith('.example')) return;
      personalSeen.add(rel);
      const ext = rel.slice(rel.lastIndexOf('.'));
      if (!TEXT_EXTS.has(ext) && !isWranglerConfig(rel)) return;
      if (statSync(full).size > 1024 * 1024) return;
      const text = readFileSync(full, 'utf8');

      if (PERSONAL_IDENTIFIER_RE.test(text)) {
        errors.push(
          `${rel}: maintainer-personal host, address, or device name (use configuration or an RFC 2606 fixture)`,
        );
      }
      if (isWranglerConfig(rel) && CLOUDFLARE_ACCOUNT_ID_RE.test(text)) {
        errors.push(`${rel}: hardcoded Cloudflare account_id (set CLOUDFLARE_ACCOUNT_ID instead)`);
      }
      if (
        (isWranglerConfig(rel) || isMaintainerScript(rel)) &&
        !referenceRailwayAllowlist.has(rel) &&
        RAILWAY_HOST_RE.test(text)
      ) {
        errors.push(
          `${rel}: hardcoded *.up.railway.app service origin (use deploy-time configuration)`,
        );
      }
    });
  }

  return errors;
}

export function runOssProofCli({ defaultRoot, argv = process.argv, ...options }) {
  const sourceExport = argv.includes('--source-export');
  const targetIdx = argv.indexOf('--root');
  const root = targetIdx >= 0 && argv[targetIdx + 1] ? resolve(argv[targetIdx + 1]) : defaultRoot;

  const errors = checkOssProof(root, { ...options, sourceExport });
  if (errors.length > 0) {
    console.error(`OSS-proof check failed (${errors.length}):`);
    for (const err of errors) console.error(`- ${err}`);
    process.exit(1);
  }
  console.log(`OSS-proof check passed (${sourceExport ? 'source-export' : 'workspace'} mode).`);
}

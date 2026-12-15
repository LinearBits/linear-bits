import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Learner-facing copy must not name our internals.
 *
 * The 2026-08 audit found a checkout dialog printing `VITE_STRIPE_PUBLISHABLE_KEY`
 * at buyers, a dashboard empty state naming "Pad ML / the catalog embedder", an
 * interviews page telling users to "Start the API", and onboarding copy about
 * "Stripe's return" and "its webhook". None of it is actionable by the reader,
 * and it tells a stranger how our stack is put together.
 *
 * Operator signal belongs in the crash report; the reader gets a sentence they
 * can act on.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');
/**
 * Learner-facing trees. `src/surfaces/platform/admin` is operator-facing by definition, and
 * `src/lib` / `src/store` are plumbing whose strings reach users only through
 * these. Scoping to `shell` alone missed the boot crash screen in `main.tsx`
 * and every string authored in `content` and `domain`.
 */
const LEARNER_TREES = ['shell', 'content', 'domain'];
const LEARNER_FILES = ['App.tsx', 'main.tsx'];

/** Terms that only make sense to us, as they appear inside a rendered string. */
const INTERNALS: readonly { pattern: RegExp; why: string }[] = [
  { pattern: /\bVITE_[A-Z0-9_]+/, why: 'env var name' },
  { pattern: /\bStart the API\b/, why: 'operator instruction' },
  { pattern: /\bPad ML\b/, why: 'internal service name' },
  { pattern: /catalog embedder/i, why: 'internal service name' },
  { pattern: /\bwebhook\b/i, why: 'payment-processor internals' },
  { pattern: /\bSite Config\b/, why: 'operator console name' },
];

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === '_generated') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return filesUnder(full);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [full] : [];
  });
}

function learnerFiles(): string[] {
  return [
    ...LEARNER_TREES.flatMap((tree) => filesUnder(join(SRC, tree))),
    ...LEARNER_FILES.map((file) => join(SRC, file)),
  ];
}

/** Only strings a user could read: JSX text and quoted literals, not identifiers. */
function copyLines(source: string): { line: string; index: number }[] {
  const lines = source.split('\n');
  let inBlockComment = false;
  return lines.flatMap((line, index) => {
    const trimmed = line.trim();
    // Comments — including the `{/* … */}` JSX form, which spans lines.
    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      return [];
    }
    if (trimmed.startsWith('{/*') || trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      return [];
    }
    if (trimmed.startsWith('*') || trimmed.startsWith('//')) return [];
    if (trimmed.startsWith('import ') || trimmed.startsWith('export ')) return [];
    // A bare identifier on its own line: a specifier inside a multi-line import,
    // or object shorthand. Never rendered, and the single-line `import` skip
    // above cannot see it — TechSkillIcon's explicit lucide map lists `Webhook`
    // both ways. JSX text is unaffected; it carries tags or spaces.
    if (/^[A-Za-z_$][A-Za-z0-9_$]*,?$/.test(trimmed)) return [];
    // An operator hint compiled into dev builds only is not shipped copy. The
    // guard is line-based, so look back for the branch that gates it.
    const devGated = lines
      .slice(Math.max(0, index - 3), index + 1)
      .some((near) => near.includes('import.meta.env.DEV'));
    if (devGated) return [];
    return [{ line, index }];
  });
}

describe('learner-facing copy', () => {
  it('never names our internals', () => {
    const offenders: string[] = [];
    for (const file of learnerFiles()) {
      // Internal sandboxes are ours, and never compiled into a shipping build.
      if (file.includes('/shell/experiments/')) continue;
      const source = readFileSync(file, 'utf8');
      for (const { line, index } of copyLines(source)) {
        // An icon NAME is a lucide identifier, not a sentence — the Tech
        // Encyclopedia legitimately picks `icon: 'Webhook'` for its API cards.
        if (/\bicon:\s*'/.test(line)) continue;
        // Reading an env var by name, or handing one to a crash report, is not copy.
        if (
          /import\.meta\.env|readEnv[A-Za-z]*\(|reportCrash\(|console\.(?:warn|error|info|log)\(/.test(
            line,
          )
        ) {
          continue;
        }
        for (const { pattern, why } of INTERNALS) {
          // Integrations and system design boards use webhook as product vocabulary.
          if (
            why === 'payment-processor internals' &&
            (file.includes('/surfaces/platform/integrations/') ||
              file.includes('/surfaces/career/interview/board/'))
          ) {
            continue;
          }
          if (pattern.test(line)) {
            // Discord admins configure their own webhook; it is product vocabulary here.
            if (
              why === 'payment-processor internals' &&
              file.endsWith('/DiscordIntegrationPage.tsx')
            ) {
              continue;
            }
            offenders.push(`${file.replace(SRC, 'src')}:${index + 1} (${why})`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSiblingSuites, suiteMountFor } from '../../../scripts/lib/siblingSuites.mjs';

const learnRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const srcRoot = path.join(learnRoot, 'src');
const config = readFileSync(path.join(learnRoot, 'vite.config.ts'), 'utf8');
const requireFromLearn = createRequire(path.join(learnRoot, 'package.json'));
const includeBlock = config.match(/optimizeDeps:\s*\{[\s\S]*?include:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
const excludeBlock = config.match(/optimizeDeps:\s*\{[\s\S]*?exclude:\s*\[([\s\S]*?)\]/)?.[1] ?? '';

/** Packages first imported from a lazy studio/admin/billing surface. */
const LAZY_SURFACE_DEPS = [
  '@tanstack/react-virtual',
  '@radix-ui/react-accordion',
  '@stripe/stripe-js',
  '@stripe/react-stripe-js',
] as const;

const SIBLING_SUITES = resolveSiblingSuites(learnRoot);
const DYNAMIC_IMPORT_SKIP =
  /^(?:\.|@\/|@admin|@linear-|virtual:|node:|react(?:\/|$)|linearAnimations\/)/;
const DYNAMIC_IMPORT_RE = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;

function walkSrc(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      walkSrc(full, out);
      continue;
    }
    if (/\.(ts|tsx)$/.test(name) && !name.includes('.test.')) out.push(full);
  }
  return out;
}

/** Vite serves a JSON entry through its JSON plugin; it is never prebundled. */
function resolvesToJson(spec: string): boolean {
  try {
    return requireFromLearn.resolve(spec).endsWith('.json');
  } catch {
    return false;
  }
}

function dynamicNpmSpecifiers(): string[] {
  const found = new Set<string>();
  for (const file of walkSrc(srcRoot)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(DYNAMIC_IMPORT_RE)) {
      const spec = match[1] ?? '';
      // `?url` / `?raw` imports resolve to an asset, not a module to prebundle.
      if (
        !spec ||
        DYNAMIC_IMPORT_SKIP.test(spec) ||
        suiteMountFor(SIBLING_SUITES, spec) !== null ||
        spec.endsWith('.css') ||
        spec.includes('?') ||
        resolvesToJson(spec)
      )
        continue;
      found.add(spec);
    }
  }
  return [...found].sort();
}

/**
 * Guards the React family staying in one Vite optimizeDeps pass.
 * A torn `react` / `react-dom/client` cache boots Learn with two Reacts and
 * dies at CookieConsentBanner / AuthProvider with
 * `Cannot read properties of null (reading 'useSyncExternalStore')`.
 */
describe('vite optimizeDeps pins the React family together', () => {
  it('includes react, react-dom, and the jsx runtimes in one include list', () => {
    expect(includeBlock).toBeTruthy();
    for (const id of [
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom',
      'react-dom/client',
      // Lazy studio canvas. Must share the cold-start React prebundle.
      '@xyflow/react',
    ]) {
      expect(includeBlock).toContain(`'${id}'`);
    }
    expect(config).toContain('cacheDir: viteCacheDir(here, optimizeCachePort, process.argv)');
    const dedupeBlock = config.match(/dedupe:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
    expect(dedupeBlock).toContain("'react'");
    expect(dedupeBlock).toContain("'react-dom'");
    // Prefix aliases make Vite 8/module federation proxy React's JSX runtimes
    // through the base package and erase their named exports at render time.
    expect(config).not.toMatch(
      /'react-dom':\s*path\.join\(repoRoot,\s*'node_modules\/react-dom'\)/,
    );
    expect(config).not.toMatch(/react:\s*path\.join\(repoRoot,\s*'node_modules\/react'\)/);
  });
});

describe('vite optimizeDeps pins deferred npm imports', () => {
  it('prebundles packages first imported from lazy studio, browse, and checkout surfaces', () => {
    expect(includeBlock).toBeTruthy();
    for (const id of LAZY_SURFACE_DEPS) {
      expect(includeBlock).toContain(`'${id}'`);
    }
  });

  it('prebundles every runtime import() of an npm package', () => {
    const specs = dynamicNpmSpecifiers();
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      // Excluded workspace entries (e.g. `@linearbits/sdk/ui`) resolve from live
      // source in dev so newly added exports never stall behind a dep prebundle.
      if (spec.startsWith('@linearbits/') && excludeBlock.includes(`'${spec}'`)) continue;
      expect(includeBlock, `missing optimizeDeps.include for import('${spec}')`).toContain(
        `'${spec}'`,
      );
    }
  });
});

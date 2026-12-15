import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { modulesOf, PLATFORM_CATEGORIES } from '@linearbits/sdk';

const modulesDir = fileURLToPath(new URL('../../modules/', import.meta.url));
const DOMAINS = PLATFORM_CATEGORIES.map((category) => category.toLowerCase());

const manifests = import.meta.glob<{ default: unknown }>('../../modules/*/*/module.ts', {
  eager: true,
});
const misplacedManifests = Object.keys(
  import.meta.glob(['../../modules/*/module.ts', '../../modules/*/*/*/**/module.ts']),
);

describe('src/modules/<domain>/<id>', () => {
  it('holds only one folder per platform category', () => {
    const entries = readdirSync(modulesDir, { withFileTypes: true }).filter(
      (entry) => !entry.name.startsWith('.'),
    );
    expect(entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name)).toEqual([]);
    const unknown = entries.map((entry) => entry.name).filter((name) => !DOMAINS.includes(name));
    expect(unknown).toEqual([]);
  });

  it('keeps every manifest at module depth', () => {
    expect(Object.keys(manifests).length).toBeGreaterThan(0);
    expect(misplacedManifests).toEqual([]);
  });

  it('files each module under the domain of its manifest category', () => {
    const misfiled = Object.entries(manifests).flatMap(([path, entry]) => {
      const [domain] = path.replace('../../modules/', '').split('/');
      return modulesOf(entry.default, path)
        .filter((mod) => mod.category.toLowerCase() !== domain)
        .map(
          (mod) => `${path}: category "${mod.category}" belongs in ${mod.category.toLowerCase()}/`,
        );
    });
    expect(misfiled).toEqual([]);
  });
});

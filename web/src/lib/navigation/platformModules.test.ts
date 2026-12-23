import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CompassIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';
import { describe, expect, it } from 'vitest';
import { resolveSiblingSuite } from '../../../scripts/lib/siblingSuites.mjs';
import { NATIVE_PLATFORM_MODULES, selectNativePlatformModules } from './platformModules';

const jobsModuleManifest = join(
  resolveSiblingSuite(fileURLToPath(new URL('../../..', import.meta.url)), 'jobs').modulesDir,
  'career/career-jobs/module.ts',
);

describe('NATIVE_PLATFORM_MODULES', () => {
  it('uses the landing page names in the learning launcher and destination tabs', () => {
    const studio = NATIVE_PLATFORM_MODULES.find((mod) => mod.id === 'learn-studio');
    const practice = NATIVE_PLATFORM_MODULES.find((mod) => mod.id === 'learn-practice');
    expect(studio?.title).toBe('LinearBits Learn');
    expect(practice?.title).toBe('Practice');
    expect(studio?.pages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: '/learn/studio', title: 'Code Studio' }),
        expect.objectContaining({ href: '/learn/map', title: 'Courses' }),
      ]),
    );
    expect(practice?.pages).toContainEqual(expect.objectContaining({ title: 'Game Dojos' }));
  });

  it('keeps standalone studio tiles aligned with their route gates', () => {
    const studio = (id: string) => NATIVE_PLATFORM_MODULES.find((mod) => mod.id === id);
    expect(studio('article-studio')).toMatchObject({
      access: 'adminTier',
      featureFlag: 'articles',
    });
    expect(studio('rooms-studio')?.featureFlag).toBe('rooms_studio');
    expect(studio('rooms-studio')?.access).toBe('adminTier');
  });

  it('loads the core in-tree native vertical modules', () => {
    const ids = NATIVE_PLATFORM_MODULES.map((mod) => mod.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'learn-studio',
        'learn-practice',
        'learn-memory',
        'learn-collab',
        'learn-editorial',
        'article-studio',
        'rooms-studio',
      ]),
    );
  });

  it('auto-discovers personal/both kernel modules without a hardcoded ID allowlist', () => {
    const load = async () => ({ default: () => null });
    const personal = defineModule({
      id: 'habit-log',
      title: 'Habit Log',
      description: 'Personal habit tracker',
      icon: CompassIcon,
      category: 'Workspace',
      scope: 'personal',
      pages: [{ path: '', title: 'Home', load }],
    });
    const workspaceOnly = defineModule({
      id: 'ledger-close',
      title: 'Ledger Close',
      description: 'Tenant-only accounting',
      icon: CompassIcon,
      category: 'Finance',
      suite: 'finance',
      scope: 'workspace',
      pages: [{ path: '', title: 'Home', load }],
    });

    expect(selectNativePlatformModules([personal, workspaceOnly])).toEqual([personal]);
  });

  it('registers career-jobs from the in-tree or sibling jobs suite when present', () => {
    const ids = NATIVE_PLATFORM_MODULES.map((mod) => mod.id);
    if (existsSync(jobsModuleManifest)) {
      expect(ids).toContain('career-jobs');
    } else {
      expect(ids).not.toContain('career-jobs');
    }
  });
});

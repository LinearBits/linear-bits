import { describe, expect, it } from 'vitest';
import { packAnimations } from '@/core/packAnimations';
import { getPackProblemLinks } from '@/core/packProblemLinks';
import { CORE_HOST_MODULES } from './coreModules';
import { installedPluginPacks, isRegisteredPackActive } from './installedPackContent';
import { isInstalledPackActive } from './installedPacks';

const on = () => true;
const off = () => false;

// The shells answer from tables generated ahead of time; a stale table would
// switch a pack off, or hide a control, without any error.
describe('generated pack tables', () => {
  it('answer for every installed pack and core module as the full registry does', () => {
    const ids = [
      ...installedPluginPacks.map(({ id }) => id),
      ...CORE_HOST_MODULES.map(({ id }) => id),
      'not-installed',
      'constructor',
    ];
    for (const id of ids) {
      for (const flags of [on, off]) {
        expect(isInstalledPackActive(id, flags), id).toBe(isRegisteredPackActive(id, flags));
      }
    }
  });

  it('carry the same doodle flag and neighbours as each pack problem', () => {
    expect(packAnimations.size).toBeGreaterThan(0);
    for (const [id, { study }] of packAnimations) {
      const links = getPackProblemLinks(id);
      expect(links?.doodles, id).toBe(study?.doodles);
      expect(links?.similar, id).toEqual(study?.similar);
    }
    expect(getPackProblemLinks('two-sum')).toBeUndefined();
  });
});

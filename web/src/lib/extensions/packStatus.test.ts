import { describe, expect, it } from 'vitest';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { inTreePlatformModules } from './installedPacks';
import { packStatus } from './packStatus';

const journal = inTreePlatformModules.find((mod) => mod.id === 'study-journal')!;

function reader(featureFlags: Record<string, boolean>, configTrusted = true) {
  return {
    isFlagEnabled: (key: string) =>
      isExtendedFeatureFlagEnabled({ featureFlags }, key, { configTrusted }),
  };
}

// Study Journal requires the core `learn` module and has its own switch, so it
// exercises every branch against the real registry and flag reader.
describe('packStatus', () => {
  it('names a switched-off core module before the pack switch', () => {
    expect(packStatus(journal, reader({ learn: false, ext_study_journal_enabled: true }))).toEqual({
      label: 'Needs Learn',
      active: false,
    });
  });

  it('reports the pack switch, then active', () => {
    expect(packStatus(journal, reader({ learn: true })).label).toBe('Module off');
    expect(packStatus(journal, reader({ learn: true, ext_study_journal_enabled: true }))).toEqual({
      label: 'Active',
      active: true,
    });
  });
});

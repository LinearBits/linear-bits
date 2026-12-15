import { describe, expect, it, vi } from 'vitest';

vi.mock('./installedPacks', async () => {
  const { defineModule } = await import('@linearbits/sdk');
  const { Compass } = await import('lucide-react');
  const load = async () => ({ default: () => null });
  const base = {
    description: 'Test module',
    icon: Compass,
    category: 'Workspace',
    scope: 'personal',
    backendModules: [],
  } as const;
  const modules = [
    defineModule({
      ...base,
      id: 'crm',
      title: 'CRM',
      requires: ['contacts'],
      pages: [{ path: '', title: 'CRM', load }],
    }),
    defineModule({
      ...base,
      id: 'contacts',
      title: 'Contacts',
      featureFlag: 'ext_contacts_enabled',
      pages: [{ path: '', title: 'Contacts', load, nav: false }],
    }),
  ];
  const byId = new Map(modules.map((mod) => [mod.id, mod]));
  const isInstalledPackActive = (id: string, isFlagEnabled: (key: string) => boolean): boolean => {
    const mod = byId.get(id);
    if (!mod) return false;
    if (mod.featureFlag && !isFlagEnabled(mod.featureFlag)) return false;
    return (mod.requires ?? []).every((req) => isInstalledPackActive(req, isFlagEnabled));
  };
  return { inTreePlatformModules: modules, isInstalledPackActive };
});

const { getGatedExtensionNavItems, isExtensionEnabled } = await import('./contributions');

function flagsFrom(...on: string[]) {
  const enabled = new Set(on);
  return { isFlagEnabled: (key: string) => enabled.has(key) };
}

describe('module-aware extension gate', () => {
  it('turns off a contribution whose required module is switched off', () => {
    expect(isExtensionEnabled('crm', undefined, flagsFrom())).toBe(false);
    expect(isExtensionEnabled('crm', undefined, flagsFrom('ext_contacts_enabled'))).toBe(true);
    expect(isExtensionEnabled('contacts', undefined, flagsFrom())).toBe(false);
  });

  it('still honors the contribution flag when the module is on', () => {
    const contactsOn = flagsFrom('ext_contacts_enabled');
    expect(isExtensionEnabled('crm', 'ext_crm_beta', contactsOn)).toBe(false);
    expect(
      isExtensionEnabled('crm', 'ext_crm_beta', flagsFrom('ext_contacts_enabled', 'ext_crm_beta')),
    ).toBe(true);
  });

  it('uses only the contribution flag for owners that are not installed modules', () => {
    expect(isExtensionEnabled(null, undefined, flagsFrom())).toBe(true);
    expect(isExtensionEnabled('core-panel', 'core_flag', flagsFrom())).toBe(false);
    expect(isExtensionEnabled('core-panel', 'core_flag', flagsFrom('core_flag'))).toBe(true);
  });

  it('hands the nav store items that carry the same gate', () => {
    const [item] = getGatedExtensionNavItems();
    expect(item?.owner).toBe('crm');
    expect(item?.isEnabled(flagsFrom())).toBe(false);
    expect(item?.isEnabled(flagsFrom('ext_contacts_enabled'))).toBe(true);
  });
});

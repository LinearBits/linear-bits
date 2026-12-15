import { describe, expect, it } from 'vitest';
import {
  buildModuleRegistry,
  definePluginPack,
  type LinearPadPluginPack,
} from '@linearbits/sdk/plugin';
import { indexPackLanguages } from './installedLanguages';
import { moduleActivationFlags } from '../../../scripts/lib/moduleActivation.mts';

const packs: LinearPadPluginPack[] = [
  definePluginPack({
    id: 'base',
    apiVersion: 1,
    version: '1.0.0',
    requires: ['billing'],
  }),
  definePluginPack({
    id: 'sql',
    apiVersion: 1,
    version: '1.0.0',
    requires: ['base', 'sandbox'],
    languages: [
      { id: 'sqlite', label: 'SQLite', aliases: ['sql', 'sqlite3'], fileExtension: '.sql' },
      { id: 'postgres', label: 'Postgres', fileExtension: '.pgsql' },
    ],
  }),
  definePluginPack({
    id: 'lua',
    apiVersion: 1,
    version: '1.0.0',
    languages: [{ id: 'lua', label: 'Lua', fileExtension: '.lua' }],
  }),
];
const registry = buildModuleRegistry(
  packs.map((pack) => ({ source: pack.id, pack })),
  {
    hostModules: [
      { id: 'billing', flag: 'billing' },
      { id: 'sandbox', flag: 'sandbox' },
    ],
  },
);
const index = indexPackLanguages(
  packs
    .filter((pack) => pack.languages?.length)
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
    .map((pack) => ({
      packId: pack.id,
      activation: moduleActivationFlags(pack.id, registry.isPackActive),
      languages: pack.languages ?? [],
    })),
);

describe('indexPackLanguages', () => {
  it('lists and resolves adapters as the pack registry does', () => {
    expect(index.languages).toEqual(registry.languages);
    for (const id of ['sqlite', ' SQL ', 'sqlite3', 'postgres', 'lua', 'zig']) {
      expect(index.getLanguageAdapter(id)).toBe(registry.getLanguageAdapter(id));
    }
  });

  it('gates a language exactly when its pack is active', () => {
    const keys = ['billing', 'sandbox'];
    for (let mask = 0; mask < 1 << keys.length; mask += 1) {
      const isFlagEnabled = (key: string) => {
        const bit = keys.indexOf(key);
        return bit >= 0 && (mask & (1 << bit)) !== 0;
      };
      const sqlActive = registry.isPackActive('sql', isFlagEnabled);
      expect(index.isLanguageEnabled('sql', isFlagEnabled)).toBe(sqlActive);
      expect(index.isLanguageEnabled('postgres', isFlagEnabled)).toBe(sqlActive);
      expect(index.isLanguageEnabled('lua', isFlagEnabled)).toBe(true);
      expect(index.isLanguageEnabled('python', isFlagEnabled)).toBe(true);
    }
  });

  it('never enables a language whose pack can never be active', () => {
    expect(moduleActivationFlags('missing', registry.isPackActive)).toBeNull();
    const never = indexPackLanguages([
      {
        packId: 'missing',
        activation: null,
        languages: [{ id: 'cobol', label: 'COBOL', fileExtension: '.cob' }],
      },
    ]);
    expect(never.isLanguageEnabled('cobol', () => true)).toBe(false);
  });
});

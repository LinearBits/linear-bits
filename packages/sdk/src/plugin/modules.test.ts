import { describe, expect, it } from 'vitest';
import {
  buildModuleRegistry,
  buildPluginRegistry,
  definePluginPack,
  validatePluginPack,
  type LinearPadPluginPack,
} from './index.js';

function pack(id: string, sections: Partial<LinearPadPluginPack> = {}): LinearPadPluginPack {
  return definePluginPack({ id, apiVersion: 1, version: '1.0.0', ...sections });
}

const entry = (p: LinearPadPluginPack) => ({ source: `${p.id}.ts`, pack: p });

describe('module fields', () => {
  it('accepts category, requires, and a backend module name', () => {
    expect(
      validatePluginPack(
        pack('crm', {
          category: 'Operations',
          requires: ['contacts'],
          backendModule: 'crm_core',
        }),
      ),
    ).toEqual({ ok: true, errors: [] });
  });

  it('rejects malformed module fields', () => {
    expect(
      validatePluginPack(
        pack('crm', {
          category: ' ',
          requires: ['crm', 'Bad', 'contacts', 'contacts'],
          backendModule: 'CRM',
        }),
      ).errors,
    ).toEqual([
      'plugin pack "crm" category must be 1-40 characters',
      'plugin pack "crm" cannot require itself',
      'plugin pack "crm" requires invalid pack ID "Bad"',
      'plugin pack "crm" requires "contacts" more than once',
      'plugin pack "crm" backendModule "CRM" must be lowercase letters, digits, - or _',
    ]);
  });

  it('lists required packs first, keeping source order otherwise', () => {
    const registry = buildPluginRegistry([
      entry(pack('alpha', { requires: ['zeta'] })),
      entry(pack('beta')),
      entry(pack('zeta', { requires: ['beta'] })),
    ]);
    expect(registry.packs.map((p) => p.id)).toEqual(['beta', 'zeta', 'alpha']);
  });

  it('builds and checks chains of thousands of dependencies without recursion', () => {
    const count = 6000;
    const id = (index: number) => `test${String(index).padStart(4, '0')}`;
    const registry = buildPluginRegistry(
      Array.from({ length: count }, (_, i) =>
        entry(pack(id(i), i + 1 < count ? { requires: [id(i + 1)] } : {})),
      ),
    );
    expect(registry.packs).toHaveLength(count);
    expect(registry.packs[0]?.id).toBe(id(count - 1));
    expect(registry.packs[count - 1]?.id).toBe(id(0));
    expect(registry.isPackActive(id(0), () => true)).toBe(true);
  });

  it('keeps the validated dependencies when a caller edits the input manifest', () => {
    const requires = ['dependency'];
    const registry = buildPluginRegistry([
      entry(pack('consumer', { requires })),
      entry(pack('dependency')),
    ]);
    requires.push('missing');
    expect(registry.isPackActive('consumer', () => true)).toBe(true);
    expect(registry.packs.find((item) => item.id === 'consumer')?.requires).toEqual(['dependency']);
  });

  it('treats a host module ID as unknown without the host catalog', () => {
    expect(() => buildPluginRegistry([entry(pack('invoices', { requires: ['billing'] }))])).toThrow(
      'requires "billing", which is not installed',
    );
  });

  it('fails startup on a missing dependency or a cycle', () => {
    expect(() => buildPluginRegistry([entry(pack('alpha', { requires: ['ghost'] }))])).toThrow(
      'alpha.ts: pack "alpha" requires "ghost", which is not installed',
    );
    expect(() =>
      buildPluginRegistry([
        entry(pack('alpha', { requires: ['beta'] })),
        entry(pack('beta', { requires: ['gamma'] })),
        entry(pack('gamma', { requires: ['alpha'] })),
      ]),
    ).toThrow('pack requires form a cycle (alpha → beta → gamma → alpha)');
  });

  it('turns a pack off when a required module is off', () => {
    const registry = buildModuleRegistry(
      [entry(pack('crm', { requires: ['contacts'] })), entry(pack('notes'))],
      { hostModules: [{ id: 'contacts', flag: 'contacts' }] },
    );
    const on = new Set<string>();
    const isOn = (key: string) => on.has(key);
    expect(registry.isPackActive('crm', isOn)).toBe(false);
    expect(registry.isPackActive('notes', isOn)).toBe(true);
    expect(registry.isPackActive('missing', isOn)).toBe(false);
    on.add('contacts');
    expect(registry.isPackActive('crm', isOn)).toBe(true);
  });

  it('resolves requirements on host modules and reserves their IDs', () => {
    const registry = buildModuleRegistry(
      [entry(pack('invoices', { requires: ['billing'] })), entry(pack('notes'))],
      { hostModules: [{ id: 'billing', flag: 'billing' }] },
    );
    expect(registry.packs.map((p) => p.id)).toEqual(['invoices', 'notes']);
    const on = new Set<string>();
    const isOn = (key: string) => on.has(key);
    expect(registry.isPackActive('invoices', isOn)).toBe(false);
    expect(registry.isPackActive('billing', isOn)).toBe(false);
    on.add('billing');
    expect(registry.isPackActive('invoices', isOn)).toBe(true);
    expect(registry.isPackActive('billing', isOn)).toBe(true);

    expect(() =>
      buildModuleRegistry([entry(pack('billing'))], {
        hostModules: [{ id: 'billing', flag: 'billing' }],
      }),
    ).toThrow('billing.ts: pack ID "billing" is reserved by the host\'s "billing" module');
    expect(() =>
      buildModuleRegistry([], {
        hostModules: [
          { id: 'jobs', flag: 'jobs' },
          { id: 'jobs', flag: 'jobs' },
        ],
      }),
    ).toThrow('host module "jobs" is declared twice');
  });

  it('lets a pack ID start with a host module ID', () => {
    const registry = buildModuleRegistry([entry(pack('learn-spanish'))], {
      hostModules: [{ id: 'learn', flag: 'learn' }],
    });
    expect(registry.packs.map((p) => p.id)).toEqual(['learn-spanish']);
  });
});

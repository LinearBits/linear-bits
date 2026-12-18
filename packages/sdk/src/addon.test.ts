import { describe, expect, it } from 'vitest';
import { buildAddonRegistry, defineAddon, validateAddon } from './addon';
import { definePlugin, validatePlugin } from './plugin/manifest';

describe('@linearbits/sdk/addon', () => {
  it('validates and registers addons by module and kind', () => {
    const localeAddon = defineAddon({
      id: 'locale-pack',
      kind: 'locale',
      targetModule: 'finance',
      version: '1.0.1',
      title: 'Sample Localization',
      payload: { country: 'EG' },
    });
    const templateAddon = defineAddon({
      id: 'label-pack',
      kind: 'templates',
      targetModule: 'price-tags',
      version: '1.1.0',
      title: 'Sample Label Templates',
      payload: { count: 10 },
    });

    const reg = buildAddonRegistry([
      { source: '@acme/locale-pack', addon: localeAddon },
      { source: '@acme/label-pack', addon: templateAddon },
    ]);

    expect(reg.get('locale-pack')?.targetModule).toBe('finance');
    expect(reg.forModule('price-tags')).toHaveLength(1);
    expect(reg.byKind('locale')).toHaveLength(1);
  });

  it('rejects duplicate addon IDs and invalid manifests', () => {
    expect(
      validateAddon({ id: 'Bad', kind: 'nope', targetModule: '', version: 'x', title: '' }).ok,
    ).toBe(false);
    const a = defineAddon({
      id: 'sample-addon',
      kind: 'industry-preset',
      targetModule: 'erp',
      version: '1.0.0',
      title: 'Sample',
      payload: {},
    });
    expect(() =>
      buildAddonRegistry([
        { source: 'a', addon: a },
        { source: 'b', addon: a },
      ]),
    ).toThrow(/duplicate addon id/);
  });
});

describe('@linearbits/sdk/plugin', () => {
  it('validates unified plugin manifests', () => {
    const p = definePlugin({ id: 'course-go', apiVersion: 1, version: '2.3.1', kind: 'course' });
    expect(p.id).toBe('course-go');
    expect(validatePlugin({ id: 'Bad', apiVersion: 2, version: 'bad' }).ok).toBe(false);
  });
});

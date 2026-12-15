import { describe, expect, it } from 'vitest';
import { defineModule, type PlatformModule } from '@linearbits/sdk';
import { normalizePackModules } from './erpContributions';

const icon = (() => null) as unknown as PlatformModule['icon'];

function sampleModule(id: string): PlatformModule {
  return defineModule({
    id,
    suite: 'crm-ops',
    title: id,
    description: id,
    icon,
    category: 'Customers',
    pages: [{ path: '', title: id, load: async () => ({ default: () => null }) }],
  });
}

describe('normalizePackModules', () => {
  it('reads single or multiple modules and skips underscore templates', () => {
    const entries = normalizePackModules({
      '../../modules/customers/field-notes/module.ts': { default: sampleModule('field-notes') },
      '../../modules/customers/route-planner/module.ts': {
        default: [sampleModule('route-planner')],
      },
      '../../modules/workspace/_starter/module.ts': { default: [sampleModule('starter')] },
    });
    expect(entries.map((e) => [e.source, e.module.id])).toEqual([
      ['src/modules/customers/field-notes/module.ts', 'field-notes'],
      ['src/modules/customers/route-planner/module.ts', 'route-planner'],
    ]);
  });

  it('refuses a module filed under a mismatched folder or an invalid default export', () => {
    expect(() =>
      normalizePackModules({
        '../../modules/customers/other/module.ts': { default: sampleModule('field-notes') },
      }),
    ).toThrow(
      'src/modules/customers/other/module.ts: module id "field-notes" must match its folder "other"',
    );
    expect(() =>
      normalizePackModules({
        '../../modules/customers/other/module.ts': { default: { nope: true } },
      }),
    ).toThrow(/every module entry must come from defineModule/);
  });
});

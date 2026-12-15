import { describe, expect, it, vi } from 'vitest';
import {
  buildPluginRegistry,
  defineLanguageAdapter,
  definePluginPack,
  validatePluginPack,
} from './index.js';
import { assertValidPluginPack } from './testing.js';

describe('@linearbits/sdk/plugin language adapters and testing harness', () => {
  it('validates and registers rich language adapters', async () => {
    const executeScratch = vi.fn(async ({ code }: { code: string }) => ({
      ok: true,
      stdout: code.toUpperCase(),
      stderr: '',
      exitCode: 0,
      timeMs: 2,
    }));

    const pack = definePluginPack({
      id: 'study-notes',
      apiVersion: 1,
      version: '1.0.0',
      languages: [
        defineLanguageAdapter({
          id: 'sqlite',
          label: 'SQLite',
          fileExtension: '.sql',
          short: 'SQL',
          subtitle: 'In-memory scratch engine',
          family: 'other',
          tone: 'good',
          lineComment: '--',
          starterTemplate: 'SELECT 1;',
          loadLanguageSupport: async () => ({}),
          executeScratch,
        }),
      ],
    });

    const verified = assertValidPluginPack(pack);
    expect(verified.id).toBe('study-notes');
    const registry = buildPluginRegistry([{ source: 'study-notes', pack }]);
    expect(registry.languages).toHaveLength(1);
    expect(registry.getLanguageAdapter('sqlite')?.short).toBe('SQL');
    const runRes = await registry
      .getLanguageAdapter('sqlite')
      ?.executeScratch?.({ code: 'select 1' });
    expect(runRes?.stdout).toBe('SELECT 1');
  });

  it('rejects malformed language adapter extras', () => {
    const res = validatePluginPack(
      definePluginPack({
        id: 'acme',
        apiVersion: 1,
        version: '1.0.0',
        languages: [
          defineLanguageAdapter({
            id: 'acmelang',
            label: 'Acme',
            fileExtension: '.acme',
            short: 'TOOLONG',
            lineComment: '',
          }),
        ],
      }),
    );
    expect(res.errors).toEqual([
      'language "acmelang" short monogram must be 1-4 characters',
      'language "acmelang" lineComment must be 1-8 characters',
    ]);
    expect(() => assertValidPluginPack({ id: 'Bad', apiVersion: 1, version: '1.0.0' })).toThrow(
      /Invalid plugin pack "Bad"/,
    );
  });
});

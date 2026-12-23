// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { LanguageSupport } from '@codemirror/language';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  getAllEditorLanguageMetas,
  resolveLanguageCommentPrefix,
  resolveLanguageMeta,
  resolveLanguageStarterTemplate,
} from '@/lib/editor/languageCatalog';
import { languageExtension, loadLanguageExtension } from '@/lib/editor/languageExtension';
import { subscribePlatformEvent } from '@/lib/extensions/events';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';
import { hasExtensionScratchRunner, runCode } from '@/lib/run/runCode';

const fakeSupport = { language: {}, support: {} } as unknown as LanguageSupport;
const executeScratch = vi.hoisted(() =>
  vi.fn(async ({ code, stdin }: { code: string; stdin?: string | undefined }) => ({
    ok: true,
    stdout: `${code.trim()}${stdin ? ` [${stdin}]` : ''}`,
    stderr: '',
    exitCode: 0,
    timeMs: 3,
  })),
);

vi.mock('@/lib/extensions/installedPackContent', async () => {
  const { buildModuleRegistry, defineLanguageAdapter, definePluginPack } =
    await import('@linearbits/sdk/plugin');
  const sql = defineLanguageAdapter({
    id: 'sqlite',
    label: 'SQLite',
    aliases: ['sql'],
    fileExtension: '.sql',
    short: 'SQL',
    subtitle: 'In-memory scratch SQL',
    family: 'other',
    tone: 'good',
    lineComment: '--',
    starterTemplate: 'SELECT 42 AS answer;',
    loadLanguageSupport: async () => fakeSupport,
    executeScratch,
  });
  const registry = buildModuleRegistry(
    [
      {
        source: 'sqlite-pack',
        pack: definePluginPack({
          id: 'sqlite-pack',
          apiVersion: 1,
          version: '1.0.0',
          requires: ['billing'],
          languages: [sql],
        }),
      },
    ],
    { hostModules: [{ id: 'billing', flag: 'billing' }] },
  );
  return { installedPluginPacks: registry.packs, isRegisteredPackActive: registry.isPackActive };
});

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { isRegisteredPackActive } = await import('@/lib/extensions/installedPackContent');
  return { inTreePlatformModules: [], isInstalledPackActive: isRegisteredPackActive };
});

vi.mock('@/lib/_generated/packLanguages', async () => {
  const { installedPluginPacks, isRegisteredPackActive } =
    await import('@/lib/extensions/installedPackContent');
  const { moduleActivationFlags } = await import('../../../scripts/lib/moduleActivation.mts');
  return {
    PACK_LANGUAGES: installedPluginPacks.flatMap((pack) =>
      pack.languages?.length
        ? [
            {
              packId: pack.id,
              activation: moduleActivationFlags(pack.id, isRegisteredPackActive),
              languages: pack.languages,
            },
          ]
        : [],
    ),
  };
});

describe('v2 language adapter & sandboxed scratch runner', () => {
  it('exposes custom monogram, subtitle, family, tone, comments, template, and lazy CodeMirror support', async () => {
    expect(resolveLanguageMeta('sql')).toEqual({
      id: 'sqlite',
      short: 'SQL',
      title: 'SQLite',
      subtitle: 'In-memory scratch SQL',
      family: 'other',
      tone: 'good',
    });
    expect(resolveLanguageCommentPrefix('sql')).toBe('--');
    expect(resolveLanguageStarterTemplate('sql')).toBe('SELECT 42 AS answer;');
    expect(getAllEditorLanguageMetas().some((m) => m.id === 'sqlite')).toBe(true);

    expect(languageExtension('sql')).toBeNull();
    const loaded = await loadLanguageExtension('sql');
    expect(loaded).toBe(fakeSupport);
    expect(languageExtension('sqlite')).toBe(fakeSupport);
  });

  it('runs unverified scratch code via executeScratch, emits run.completed, and refuses metered problem runs', async () => {
    expect(hasExtensionScratchRunner('sql')).toBe(true);
    expect(hasExtensionScratchRunner('unknown')).toBe(false);

    const events: unknown[] = [];
    const off = subscribePlatformEvent('run.completed', (payload) => events.push(payload));

    const scratchRes = await runCode({
      lang: 'sql',
      code: 'SELECT 1;',
      stdin: 'row1',
    });
    expect(scratchRes.ok).toBe(true);
    expect(scratchRes.stdout).toBe('SELECT 1; [row1]');
    expect(events).toEqual([{ problemId: null, language: 'sqlite', ok: true, verified: false }]);

    // Never allow an extension scratch runner to stand in for a problem-scoped metered run
    const problemScoped = await runCode({
      lang: 'sql',
      code: 'SELECT 1;',
      meterProblemId: 'two-sum',
    });
    expect(problemScoped.ok).toBe(false);
    expect(problemScoped.error).toMatch(/isn't supported yet/);
    off();
  });

  it('does not dispatch a pre-canceled scratch run to the language adapter', async () => {
    executeScratch.mockClear();
    const controller = new AbortController();
    controller.abort();
    const result = await runCode({ lang: 'sql', code: 'SELECT 1;', signal: controller.signal });
    expect(result).toMatchObject({ ok: false, error: 'Run canceled' });
    expect(executeScratch).not.toHaveBeenCalled();
  });

  it('returns promptly on scratch cancellation and ignores the eventual adapter result', async () => {
    let finishAdapter!: () => void;
    executeScratch.mockReturnValueOnce(
      new Promise((resolve) => {
        finishAdapter = () =>
          resolve({ ok: true, stdout: 'late result', stderr: '', exitCode: 0, timeMs: 100 });
      }),
    );
    const report = vi.fn();
    const unsubscribe = subscribePlatformEvent('run.completed', report);
    const controller = new AbortController();
    const run = runCode({ lang: 'sql', code: 'SELECT 1;', signal: controller.signal });
    await Promise.resolve();
    controller.abort();
    try {
      const canceled = await Promise.race([
        run,
        new Promise((resolve) => setTimeout(() => resolve(null), 0)),
      ]);
      expect(canceled).toMatchObject({ ok: false, error: 'Run canceled' });
    } finally {
      finishAdapter();
      await run;
      unsubscribe();
    }
    expect(report).not.toHaveBeenCalled();
  });

  it('hides and refuses to run a language whose module is switched off', async () => {
    const runtime = createTestRuntime();
    publishExtensionFlagConfig({ featureFlags: { billing: false } }, true, runtime);
    try {
      expect(hasExtensionScratchRunner('sql', runtime)).toBe(false);
      expect(getAllEditorLanguageMetas(runtime).some((m) => m.id === 'sqlite')).toBe(false);
      const res = await runCode({ lang: 'sql', code: 'SELECT 1;' }, runtime);
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/isn't supported yet/);
    } finally {
      publishExtensionFlagConfig({ featureFlags: {} }, true, runtime);
    }
  });
});

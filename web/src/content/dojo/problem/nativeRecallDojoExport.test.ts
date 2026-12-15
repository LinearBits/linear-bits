import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from './_generated/problemDojoPluginIds';
import {
  importNativeGeneratedModule,
  nativeLearnAppFile,
} from '@/lib/utils/importNativeGeneratedModule.testSupport';

const nativeIndex = nativeLearnAppFile('src/data/recallDojoPluginIds.ts');

describe.skipIf(!nativeIndex)('native Recall Dojo export parity', () => {
  it('exposes only authored eligibility to native with no grading content', async () => {
    const { hasRecallDojoDefinition, RECALL_DOJO_PLUGIN_IDS } = await importNativeGeneratedModule<{
      hasRecallDojoDefinition: (pluginId: string) => boolean;
      RECALL_DOJO_PLUGIN_IDS: readonly string[];
    }>(nativeIndex!);
    expect(RECALL_DOJO_PLUGIN_IDS).toEqual([...AUTHORED_PROBLEM_DOJO_PLUGIN_IDS].sort());
    for (const pluginId of RECALL_DOJO_PLUGIN_IDS)
      expect(hasRecallDojoDefinition(pluginId)).toBe(true);
    expect(hasRecallDojoDefinition(` ${RECALL_DOJO_PLUGIN_IDS[0]?.toUpperCase()} `)).toBe(true);
    expect(hasRecallDojoDefinition('not-an-authored-dojo')).toBe(false);
    const nativeSource = readFileSync(nativeIndex!, 'utf8');
    expect(nativeSource).not.toMatch(/answerId|explanation|descriptor|options|prompt/);
  });
});

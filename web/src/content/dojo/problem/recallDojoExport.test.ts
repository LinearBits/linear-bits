import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from './_generated/problemDojoPluginIds';
import { loadProblemDojoDefinition } from './loadProblemDojoDefinition';
import type { ProblemDojoDefinition } from './problemDojoTypes';

const artifact = fileURLToPath(
  new URL(
    '../../../../../backend/internal/domains/learning/learning/recall_dojos.json',
    import.meta.url,
  ),
);
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

describe('backend Recall Dojo export', () => {
  it('preserves every canonical authored question, answer, explanation and stable content version', async () => {
    const exported = JSON.parse(readFileSync(artifact, 'utf8')) as {
      schemaVersion: number;
      definitionCount: number;
      sourceDigest: string;
      definitions: { contentVersion: string; definition: ProblemDojoDefinition }[];
    };
    expect(exported.schemaVersion).toBe(1);
    expect(exported.definitionCount).toBe(AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.length);
    expect(exported.definitions.map((row) => row.definition.descriptor.pluginId)).toEqual(
      [...AUTHORED_PROBLEM_DOJO_PLUGIN_IDS].sort(),
    );
    expect(exported.sourceDigest).toBe(digest(exported.definitions));
    for (const { definition, contentVersion } of exported.definitions) {
      const canonical = await loadProblemDojoDefinition(definition.descriptor.pluginId);
      expect(definition, definition.descriptor.pluginId).toEqual(canonical);
      expect(contentVersion, definition.descriptor.pluginId).toBe(digest(canonical));
    }
  });
});

import { describe, expect, it } from 'vitest';
import { listCurated } from '@linear-anim/animations/authoring';
import {
  assembleDraft,
  capToMaxPieces,
  MAX_PIECES,
  mergeBraceOnlyPieces,
  resolveCodePieces,
  stripPreamblePieces,
} from '@/lib/code';

function pluginReference(code: unknown): string {
  if (typeof code === 'string') return code;
  if (code && typeof code === 'object' && 'text' in code && typeof code.text === 'string') {
    return code.text;
  }
  return '';
}

function norm(s: string): string {
  return s
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim();
}

function curatedMatchesSource(
  source: string,
  curated: NonNullable<ReturnType<typeof listCurated>[0]['codePieces']>,
): boolean {
  const stripped = stripPreamblePieces(mergeBraceOnlyPieces(curated));
  const capped = capToMaxPieces(stripped);
  return !source.trim() || norm(assembleDraft(source, capped)) === norm(source);
}

/**
 * Live gate: every plugin with assemble/reassemble pieces resolves to at most
 * MAX_PIECES blocks so the tray stays readable in assemble mode.
 */
describe('codePieces integrity (live)', () => {
  it('curated and resolved codePieces are at most MAX_PIECES', () => {
    const failures: string[] = [];
    for (const plugin of listCurated()) {
      const curated = plugin.codePieces;
      if (curated && curated.length > MAX_PIECES) {
        failures.push(`${plugin.meta.id}: authored ${curated.length} pieces`);
      }
      const reference = pluginReference(plugin.code);
      const pieces = resolveCodePieces(reference, curated);
      if (pieces && pieces.length > MAX_PIECES) {
        failures.push(`${plugin.meta.id}: resolved ${pieces.length} pieces`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('plugins with source or authored pieces resolve assemble trays', () => {
    const failures: string[] = [];
    for (const plugin of listCurated()) {
      const reference = pluginReference(plugin.code);
      const hasSource = !!reference.trim();
      const hasCurated = !!plugin.codePieces?.length;
      if (!hasSource && !hasCurated) continue;
      const pieces = resolveCodePieces(reference, plugin.codePieces);
      if (!pieces) failures.push(plugin.meta.id);
    }
    expect(failures).toEqual([]);
  });

  it('resolved codePieces reassemble to the plugin source when matching', () => {
    const failures: string[] = [];
    for (const plugin of listCurated()) {
      const reference = pluginReference(plugin.code);
      if (!reference.trim()) continue;
      const curated = plugin.codePieces;
      if (curated?.length && !curatedMatchesSource(reference, curated)) continue;
      const pieces = resolveCodePieces(reference, curated);
      if (!pieces) continue;
      const draft = assembleDraft(reference, pieces).trimEnd();
      if (draft !== reference.trimEnd()) {
        failures.push(plugin.meta.id);
      }
    }
    expect(failures).toEqual([]);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';

const descriptorSpy = vi.hoisted(() => ({ calls: 0 }));

vi.mock('./buildProblemDojoDefinition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./buildProblemDojoDefinition')>();
  return {
    ...actual,
    buildProblemDojoDescriptor: (...args: Parameters<typeof actual.buildProblemDojoDescriptor>) => {
      descriptorSpy.calls += 1;
      return actual.buildProblemDojoDescriptor(...args);
    },
  };
});

describe('problem dojo catalog descriptors', () => {
  it('loads one definition without deriving every descriptor, then builds the list once', async () => {
    const catalog = await import('./problemDojoCatalog');
    const pluginId = staticCatalog.items.find(
      (item) => item.pluginId === 'binary-search',
    )!.pluginId!;

    expect(catalog.getProblemDojoDefinitionForPlugin(pluginId)?.descriptor.pluginId).toBe(pluginId);
    expect(descriptorSpy.calls).toBe(0);

    const descriptors = catalog.listProblemDojoDescriptors();
    expect(descriptors.length).toBeGreaterThan(0);
    expect(descriptorSpy.calls).toBe(descriptors.length);

    expect(catalog.listProblemDojoDescriptors()).toBe(descriptors);
    const first = descriptors[0]!;
    expect(catalog.getProblemDojoDescriptor(first.gameId)).toBe(first);
    expect(catalog.getProblemDojoDescriptorForPlugin(first.pluginId)).toBe(first);
    expect(catalog.listProblemDojoDefinitions().map((d) => d.descriptor.gameId)).toEqual(
      descriptors.map((d) => d.gameId),
    );
    expect(descriptorSpy.calls).toBe(descriptors.length);
  });
});

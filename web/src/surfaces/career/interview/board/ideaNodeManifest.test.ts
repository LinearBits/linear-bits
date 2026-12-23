import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { IdeaNote } from './ideaBoardDocument';
import { IDEA_NODE_MANIFEST, type LazyIdeaKind } from './ideaNodeManifest';
import { loadedNodeKind, preloadAllNodeKinds } from './ideaNodeLoader';

const note = (kind: LazyIdeaKind, meta: Record<string, unknown>) =>
  ({ id: 'n', kind, title: '', body: '', meta }) as unknown as IdeaNote;

describe('ideaNodeManifest', () => {
  it('says what each code-split kind module says', async () => {
    const runtime = createTestRuntime();
    await preloadAllNodeKinds(runtime);
    for (const kind of Object.keys(IDEA_NODE_MANIFEST) as LazyIdeaKind[]) {
      const manifest = IDEA_NODE_MANIFEST[kind];
      const module = loadedNodeKind(kind, runtime);
      expect(module, kind).toBeDefined();
      const pick = (source: {
        kind: unknown;
        label: unknown;
        icon: unknown;
        size: unknown;
        minSize: unknown;
        edit?: unknown;
        reader?: unknown;
      }) => ({
        kind: source.kind,
        label: source.label,
        icon: source.icon,
        size: source.size,
        minSize: source.minSize,
        edit: source.edit,
        reader: source.reader ?? false,
      });
      expect(pick(manifest), kind).toEqual(pick(module!));
      for (const meta of [{}, { scratch: true }, { entity: 'dojo' }]) {
        expect(manifest.skin?.(note(kind, meta)), `${kind} skin`).toBe(
          module!.skin?.(note(kind, meta)),
        );
      }
    }
  }, 60_000);
});

import { describe, expect, it, vi } from 'vitest';
import {
  buildPluginRegistry,
  HOST_API_VERSION,
  SUPPORTED_API_VERSIONS,
  defineLanguageAdapter,
  definePluginPack,
  defineProblemAnimation,
  defineProblemVariant,
  validatePluginPack,
  type LinearPadPluginPack,
} from './index.js';

function pack(id: string, sections: Partial<LinearPadPluginPack> = {}): LinearPadPluginPack {
  return definePluginPack({ id, apiVersion: 1, version: '1.0.0', ...sections });
}

describe('@linearbits/sdk/plugin', () => {
  it('accepts a namespaced pack and leaves its animation loaders idle', () => {
    const load = vi.fn(async () => {
      throw new Error('Only consumers load this animation');
    });
    const head = 'ext-acme-tree-search';
    const alternative = `${head}--binary`;
    const meta = {
      id: head,
      title: 'Tree Search',
      summary: 'Locate a node by key',
      difficulty: 'Easy',
      tags: ['trees'],
    } as const;
    const kit = pack('acme', {
      problems: [
        defineProblemAnimation({ meta, load }),
        defineProblemAnimation({ meta: { ...meta, id: alternative }, load }),
      ],
      variants: [defineProblemVariant({ problemId: head, animations: [head, alternative] })],
      languages: [
        defineLanguageAdapter({
          id: 'zig',
          label: 'Zig',
          fileExtension: '.zig',
          aliases: ['ziglang'],
        }),
      ],
    });

    const registry = buildPluginRegistry([{ source: 'acme.ts', pack: kit }]);
    expect(registry.packs.map((entry) => entry.id)).toEqual(['acme']);
    expect(registry.getLanguageAdapter(' ZiGLang ')?.id).toBe('zig');
    expect(load).not.toHaveBeenCalled();
    expect(SUPPORTED_API_VERSIONS).toContain(HOST_API_VERSION);
  });

  it('rejects unsupported versions, malformed metadata, and unowned IDs', () => {
    expect(
      validatePluginPack({
        apiVersion: 2,
        id: 'bad_pack',
        version: 'latest',
        languages: 'bad',
      } as unknown as LinearPadPluginPack).errors,
    ).toEqual([
      'plugin pack ID "bad_pack" must be lowercase kebab-case',
      'plugin pack "bad_pack" targets apiVersion 2, but this Linear Pad supports 1',
      'plugin pack "bad_pack" must use a semantic version',
      'languages must be an array',
    ]);
    const errors = validatePluginPack(
      pack('acme', {
        problems: [
          {
            meta: { id: 'search', title: 'Search', summary: 'Find', difficulty: 'Easy', tags: [] },
            load: async () => ({}) as never,
          },
        ],
      }),
    ).errors;
    expect(errors).toEqual(['"search" must start with "ext-acme-"']);
    expect(validatePluginPack(pack('acme', { description: '' })).errors).toEqual([
      'plugin pack "acme" description must be 1-280 characters',
    ]);
    expect(validatePluginPack(pack('acme', { trackSection: 'Mathematics' })).ok).toBe(true);
    expect(validatePluginPack(pack('acme', { trackSection: ' ' })).errors).toEqual([
      'plugin pack "acme" trackSection must be 1-40 characters',
    ]);
  });

  it('rejects pack IDs whose ext- namespaces overlap', () => {
    expect(() =>
      buildPluginRegistry([
        { source: 'a.ts', pack: pack('foo') },
        { source: 'b.ts', pack: pack('foo-bar') },
      ]),
    ).toThrow(/overlaps pack "foo"/);
    expect(() =>
      buildPluginRegistry([
        { source: 'a.ts', pack: pack('foo') },
        { source: 'b.ts', pack: pack('foobar') },
      ]),
    ).not.toThrow();
  });

  it('rejects references to undeclared animations and duplicate pack IDs', () => {
    const absent = pack('acme', {
      variants: [{ problemId: 'ext-acme-search', animations: ['ext-acme-search'] }],
    });
    expect(() => buildPluginRegistry([{ source: 'acme.ts', pack: absent }])).toThrow(
      /undeclared animation/,
    );
    expect(() =>
      buildPluginRegistry([
        { source: 'second.ts', pack: pack('acme') },
        { source: 'first.ts', pack: pack('acme') },
      ]),
    ).toThrow(/second\.ts: duplicate pack "acme".*first\.ts/);
  });

  it('rejects overlapping language IDs and aliases without changing another registry', () => {
    const zig = defineLanguageAdapter({
      id: 'zig',
      label: 'Zig',
      fileExtension: '.zig',
      aliases: ['ziglang'],
    });
    const base = { source: 'acme.ts', pack: pack('acme', { languages: [zig] }) };
    const registry = buildPluginRegistry([base]);
    const duplicate = {
      source: 'beta.ts',
      pack: pack('beta', { languages: [{ ...zig, id: 'ziglang', aliases: [] }] }),
    };
    expect(() => buildPluginRegistry([base, duplicate])).toThrow(/duplicate language "ziglang"/);
    expect(() => buildPluginRegistry([base], ['ziglang'])).toThrow(/built-in editor/);
    expect(registry.getLanguageAdapter('ziglang')).toEqual(zig);
    expect(validatePluginPack(pack('beta', { languages: [{ ...zig, aliases: ['py'] }] })).ok).toBe(
      false,
    );
  });
});

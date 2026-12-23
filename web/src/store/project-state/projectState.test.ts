import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import {
  decodeProjectState,
  encodeProjectState,
  filterKnownNodes,
  projectStateFromJson,
} from './projectState';
import { getPanelConfig } from '@/core/panelRegistry';
import { PANEL_ALIASES, resolvePanelKind } from '@/core/panelAliases';

function panelNode(kind: string): Node {
  return { id: kind, type: 'panel', position: { x: 0, y: 0 }, data: { kind } };
}

/**
 * Alias-first invariant: a saved board carrying any consolidated (removed) panel
 * kind must survive `filterKnownNodes` (which drops kinds with no getPanelConfig)
 * and resolve to its canonical surface. Guards against a deletion regressing into
 * silent data loss on load.
 */
describe('filterKnownNodes — consolidated legacy kinds survive load', () => {
  const removedKinds = Object.keys(PANEL_ALIASES);

  it('covers every removed panel id via the alias table', () => {
    expect(removedKinds.sort()).toEqual(
      [
        'assemble',
        'reassemble',
        'recall',
        'typing',
        'cheatsheet',
        'cheat',
        'design-mermaid',
        'hints',
        'jigsaw',
        'watch',
        'replay',
        'badges',
        'cases',
        'simulate',
      ].sort(),
    );
  });

  it('keeps a saved node for each removed kind', () => {
    for (const kind of removedKinds) {
      const kept = filterKnownNodes([panelNode(kind)]);
      expect(kept, `${kind} was dropped from the loaded board`).toHaveLength(1);
    }
  });

  it('resolves each removed kind to a real canonical panel config', () => {
    for (const kind of removedKinds) {
      const canonical = resolvePanelKind(kind);
      const config = getPanelConfig(kind);
      expect(config, `${kind} → ${canonical} has no registry config`).toBeDefined();
      expect(config!.id).toBe(canonical);
    }
  });

  it('still drops genuinely unknown panel kinds', () => {
    expect(filterKnownNodes([panelNode('not-a-real-panel')])).toHaveLength(0);
  });
});

describe('project state share hardening', () => {
  it('strips guestToken from unsigned ?state= blobs', () => {
    const encoded = encodeProjectState({
      version: 1,
      share: { item: 'two-sum', guestToken: 'injected-invite' },
      nodes: [],
      edges: [],
    });
    expect(decodeProjectState(encoded)?.share.guestToken).toBeUndefined();
    expect(decodeProjectState(encoded)?.share.item).toBe('two-sum');
  });

  it('drops malformed node and edge entries without rejecting the project', () => {
    const loaded = projectStateFromJson(
      JSON.stringify({
        version: 1,
        share: { item: 'two-sum' },
        nodes: [null, 7, panelNode('overview')],
        edges: [null, { id: 'e1', source: 'overview', target: 'overview' }],
      }),
    );
    expect(loaded?.nodes.map((n) => n.id)).toEqual(['overview']);
    expect(loaded?.edges.map((e) => e.id)).toEqual(['e1']);
  });

  it('rejects oversized encoded or JSON state', () => {
    expect(decodeProjectState('x'.repeat(200_001))).toBeNull();
    expect(projectStateFromJson(`{"version":1${' '.repeat(500_001)}}`)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { MarkerType, type Edge } from '@xyflow/react';
import {
  applyEdgeAppearance,
  cleanEdgeLabel,
  cleanEdgeStroke,
  edgeAppearanceOf,
  edgeAppearanceSignature,
  edgeRouteOf,
  withEdgeAppearance,
} from './edgeAppearance';

const DEFAULTS = { arrow: false, animated: true };

const edge = (data: Record<string, unknown> = {}, extra: Partial<Edge> = {}): Edge => ({
  id: 'e1',
  source: 'a',
  target: 'b',
  type: 'removable',
  animated: true,
  style: { stroke: 'var(--edge)', strokeWidth: 1.5 },
  data: { pathType: 'bezier', label: '·', ...data },
  ...extra,
});

describe('edgeAppearanceOf', () => {
  it('keeps only valid overrides, since a peer may write anything into data', () => {
    expect(
      edgeAppearanceOf(
        edge({
          route: 'floating',
          stroke: 'var(--good)',
          arrow: 'sideways',
          dash: 'dotted',
          motion: 42,
          label: 'calls',
        }),
      ),
    ).toEqual({ route: 'floating', stroke: 'var(--good)', dash: 'dotted', label: 'calls' });
  });

  it('refuses strokes shaped like declarations or markup', () => {
    expect(cleanEdgeStroke('red; background: url(x)')).toBeUndefined();
    expect(cleanEdgeStroke('<script>')).toBeUndefined();
    expect(cleanEdgeStroke('x'.repeat(81))).toBeUndefined();
    expect(cleanEdgeStroke('color-mix(in srgb, var(--accent) 60%, transparent)')).toBe(
      'color-mix(in srgb, var(--accent) 60%, transparent)',
    );
  });

  it('flattens a label to one bounded line', () => {
    expect(cleanEdgeLabel('a\nb\tc')).toBe('a b c');
    expect(cleanEdgeLabel('y'.repeat(200))).toHaveLength(60);
  });
});

describe('edgeRouteOf', () => {
  it('prefers the per-edge route over the board path type', () => {
    expect(edgeRouteOf(edge({ route: 'step' }))).toBe('step');
    expect(edgeRouteOf(edge({ pathType: 'straight' }))).toBe('straight');
    expect(edgeRouteOf({ data: undefined })).toBe('bezier');
  });

  it('keeps the pre-route fallback: an unknown path type draws as rounded steps', () => {
    expect(edgeRouteOf(edge({ pathType: 'simplebezier' }))).toBe('smoothstep');
    expect(edgeRouteOf(edge({ pathType: undefined }))).toBe('bezier');
    // `floating` exists only as a toolbar route, never as a board path type.
    expect(edgeRouteOf(edge({ pathType: 'floating' }))).toBe('smoothstep');
    expect(edgeRouteOf(edge({ route: 'nonsense', pathType: 'step' }))).toBe('step');
  });
});

describe('applyEdgeAppearance', () => {
  it('returns an untouched edge as the same object', () => {
    const e = edge();
    expect(applyEdgeAppearance(e)).toBe(e);
  });

  it('keeps a plugin-built marker when the edge has no arrow override', () => {
    const marker = { type: MarkerType.Arrow, color: 'var(--edge)' };
    const out = applyEdgeAppearance(edge({ stroke: 'var(--bad)' }, { markerEnd: marker }));
    expect(out.markerEnd).toEqual({ ...marker, color: 'var(--bad)' });
    expect(out.style?.stroke).toBe('var(--bad)');
  });

  it('draws arrowheads, dashes and motion from the overrides', () => {
    const out = applyEdgeAppearance(edge({ arrow: 'both', dash: 'dashed', motion: 'packets' }));
    expect(out.markerEnd).toMatchObject({ type: MarkerType.ArrowClosed });
    expect(out.markerStart).toMatchObject({ type: MarkerType.ArrowClosed });
    expect(out.style?.strokeDasharray).toBe('7 5');
    expect(out.animated).toBe(false);
  });

  it('gives back the same object for a wire already drawn to its overrides', () => {
    const drawn = applyEdgeAppearance(edge({ stroke: 'var(--bad)', arrow: 'end', dash: 'dotted' }));
    expect(applyEdgeAppearance(drawn)).toBe(drawn);
  });

  it('hides the reconnect handles on a floating wire, and brings them back off it', () => {
    const floating = withEdgeAppearance(edge(), { route: 'floating' }, DEFAULTS);
    expect(floating.reconnectable).toBe(false);
    const curved = withEdgeAppearance(floating, { route: 'bezier' }, DEFAULTS);
    expect(curved).not.toHaveProperty('reconnectable');
    const reset = withEdgeAppearance(floating, { route: undefined }, DEFAULTS);
    expect(reset).not.toHaveProperty('reconnectable');
  });

  it('removes the markers for arrow none', () => {
    const out = applyEdgeAppearance(
      edge({ arrow: 'none' }, { markerEnd: { type: MarkerType.ArrowClosed } }),
    );
    expect(out.markerEnd).toBeUndefined();
    expect(out.markerStart).toBeUndefined();
  });
});

describe('withEdgeAppearance', () => {
  it('merges a toolbar change into data and restyles at once', () => {
    const out = withEdgeAppearance(edge(), { stroke: 'var(--accent)', arrow: 'end' }, DEFAULTS);
    expect(out.data).toMatchObject({ stroke: 'var(--accent)', arrow: 'end', label: '·' });
    expect(out.style?.stroke).toBe('var(--accent)');
    expect(out.markerEnd).toMatchObject({ color: 'var(--accent)' });
  });

  it('puts a cleared override back to the board style', () => {
    const styled = withEdgeAppearance(
      edge(),
      { stroke: 'var(--bad)', arrow: 'both', dash: 'dotted', motion: 'none', route: 'step' },
      DEFAULTS,
    );
    const reset = withEdgeAppearance(
      styled,
      { stroke: undefined, arrow: undefined, dash: undefined, motion: undefined, route: undefined },
      DEFAULTS,
    );
    expect(edgeAppearanceOf(reset)).toEqual({ label: '·' });
    expect(reset.style?.stroke).toBe('var(--edge)');
    expect(reset.style?.strokeDasharray).toBeUndefined();
    expect(reset.markerStart).toBeUndefined();
    expect(reset.markerEnd).toBeUndefined();
    expect(reset.animated).toBe(true);
  });

  it('restores the board arrow when the board draws arrows', () => {
    const none = withEdgeAppearance(edge(), { arrow: 'none' }, { arrow: true, animated: false });
    expect(none.markerEnd).toBeUndefined();
    const back = withEdgeAppearance(none, { arrow: undefined }, { arrow: true, animated: false });
    expect(back.markerEnd).toMatchObject({ type: MarkerType.ArrowClosed });
  });
});

describe('edgeAppearanceSignature', () => {
  it('changes with every peer-visible override and ignores the rest', () => {
    const base = edgeAppearanceSignature(edge());
    expect(edgeAppearanceSignature(edge({ stroke: 'var(--good)' }))).not.toBe(base);
    expect(edgeAppearanceSignature(edge({ route: 'floating' }))).not.toBe(base);
    expect(edgeAppearanceSignature(edge({ motion: 'packets' }))).not.toBe(base);
    expect(edgeAppearanceSignature(edge({}, { selected: true }))).toBe(base);
  });
});

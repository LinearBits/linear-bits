/**
 * @vitest-environment happy-dom
 *
 * Guard test: MiniFlowPreview must stay a STATELESS, display-only surface.
 * The spec carries data only (no function-valued fields anywhere), and the
 * wrapper renders inert (pointer-events: none via .mini-flow-preview,
 * aria-hidden) so live handlers can never sneak back into card previews.
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MiniFlowPreview, type MiniFlowSpec } from './nodes/MiniFlowPreview';

/** Compile-time guard: if any MiniFlowSpec field ever admits a function type, this stops building. */
type NoFunctions<T> = T extends (...args: never[]) => unknown
  ? never
  : T extends object
    ? { [K in keyof T]: NoFunctions<T[K]> }
    : T;
const _specIsDataOnly: NoFunctions<MiniFlowSpec> = null as unknown as MiniFlowSpec;
void _specIsDataOnly;

function functionPaths(value: unknown, path = '$', seen = new Set<object>()): string[] {
  if (typeof value === 'function') return [path];
  if (!value || typeof value !== 'object') return [];
  if (seen.has(value)) return [];
  seen.add(value);
  return Object.entries(value as Record<string, unknown>).flatMap(([key, v]) =>
    functionPaths(v, `${path}.${key}`, seen),
  );
}

function sampleSpec(): MiniFlowSpec {
  return {
    nodes: [
      { id: 'in', label: 'Ingest', meta: 'events', accent: 'blue', x: 0, y: 0 },
      { id: 'proc', label: 'Process', accent: 'violet', x: 140, y: 0 },
      { id: 'out', label: 'Serve', meta: 'p99 8ms', accent: 'mint', x: 280, y: 0 },
    ],
    edges: [
      ['in', 'proc'],
      ['proc', 'out'],
    ],
  };
}

describe('MiniFlowPreview guard', () => {
  it('spec objects carry no function-valued fields at any depth', () => {
    expect(functionPaths(sampleSpec())).toEqual([]);
  });

  it('renders an inert wrapper: pointer-events-none class and aria-hidden', () => {
    render(createElement(MiniFlowPreview, { spec: sampleSpec() }));
    const wrapper = document.querySelector('.mini-flow-preview');
    expect(wrapper).not.toBeNull();
    expect(wrapper!.getAttribute('aria-hidden')).toBe('true');
    expect(wrapper!.className).toContain('nodrag');
    expect(wrapper!.className).toContain('nowheel');
    expect(wrapper!.querySelector('svg')).not.toBeNull();
    expect(wrapper!.querySelector('.react-flow')).toBeNull();
  });

  it('the stylesheet backs .mini-flow-preview with pointer-events: none', async () => {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const css = await fs.readFile(
      path.resolve(__dirname, '../../../../styles/course-canvas.css'),
      'utf8',
    );
    const block = css.match(/\.mini-flow-preview\s*\{[^}]*\}/);
    expect(block?.[0]).toContain('pointer-events: none');
  });
});

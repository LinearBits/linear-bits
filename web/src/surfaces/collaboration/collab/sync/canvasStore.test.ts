import { describe, expect, it } from 'vitest';
import { mapListCanvasesResult, type CanvasListRow } from './canvasStore';
import type { PlatformResult } from '@/platform/api/platformClient';

describe('mapListCanvasesResult', () => {
  it('reads camelCase rows from the current API', () => {
    const result = mapListCanvasesResult({
      ok: true,
      status: 200,
      data: [{ id: 'c1', title: 'Board', roomCode: 'ABCD', updatedAt: '2026-01-01T00:00:00Z' }],
    });
    expect(result).toEqual({
      ok: true,
      items: [
        {
          id: 'c1',
          title: 'Board',
          roomCode: 'ABCD',
          updatedAt: '2026-01-01T00:00:00Z',
          archivedAt: null,
        },
      ],
    });
  });

  it('carries the archive stamp', () => {
    const result = mapListCanvasesResult({
      ok: true,
      status: 200,
      data: [{ id: 'a', title: 'A', archivedAt: '2026-11-02T00:00:00Z' }],
    });
    expect(result.ok && result.items.map((c) => c.archivedAt)).toEqual(['2026-11-02T00:00:00Z']);
  });

  it('defaults a row missing the optional fields', () => {
    const result = mapListCanvasesResult({
      ok: true,
      status: 200,
      data: [{ id: 'c3', title: 'Bare' }],
    });
    expect(result.ok && result.items[0]).toEqual({
      id: 'c3',
      title: 'Bare',
      roomCode: null,
      updatedAt: '',
      archivedAt: null,
    });
  });

  it('treats a null body as an empty list', () => {
    const result = mapListCanvasesResult({ ok: true, status: 200, data: null });
    expect(result).toEqual({ ok: true, items: [] });
  });

  it('passes the server error through', () => {
    const result = mapListCanvasesResult({ ok: false, status: 403, error: 'Forbidden' });
    expect(result).toEqual({ ok: false, error: 'Forbidden', status: 403 });
  });

  it('substitutes a default when the failure carries no message', () => {
    const result = mapListCanvasesResult({ ok: false, status: 500 } as PlatformResult<
      CanvasListRow[]
    >);
    expect(result).toEqual({ ok: false, error: 'Failed to load canvases', status: 500 });
  });
});

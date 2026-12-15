/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useHiddenColumns } from './useHiddenColumns';
import type { ResourceMeta } from './resourceApi';

const meta: ResourceMeta = {
  name: 'widgets',
  label: 'Widgets',
  group: 'System',
  icon: 'Table2',
  pk: 'id',
  pkType: 'text',
  fields: [
    { name: 'id', type: 'text', editable: false, required: true },
    { name: 'name', type: 'text', editable: true, required: true },
    { name: 'payload', type: 'jsonb', editable: true, required: false, heavy: true },
  ],
  searchable: ['name'],
  defaultSort: 'name',
  defaultOrder: 'asc',
  readOnly: false,
  canCreate: true,
  canEdit: true,
  canDelete: true,
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('useHiddenColumns', () => {
  it('repairs stale preferences and never hides the primary key or heavy fields', async () => {
    localStorage.setItem(
      'admin:cols:widgets',
      JSON.stringify(['id', 'name', 'payload', 'removed_column']),
    );

    const { result } = renderHook(() => useHiddenColumns(meta));
    await waitFor(() => expect([...result.current.hiddenCols]).toEqual(['name']));
    expect(JSON.parse(localStorage.getItem('admin:cols:widgets') ?? '[]')).toEqual(['name']);

    act(() => result.current.toggleCol('id'));
    act(() => result.current.toggleCol('payload'));
    act(() => result.current.toggleCol('removed_column'));
    expect([...result.current.hiddenCols]).toEqual(['name']);
  });
});

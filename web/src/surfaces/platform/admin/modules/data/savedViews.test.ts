/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSavedViews, savedViewsKey } from './savedViews';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('loadSavedViews', () => {
  it('keeps well-formed views and drops malformed entries and filters', () => {
    localStorage.setItem(
      savedViewsKey('users'),
      JSON.stringify([
        { id: 'a', name: 'Admins', filters: [{ col: 'role', op: '', value: 'admin' }, { col: 1 }] },
        { id: 'b', name: '   ' },
        'junk',
        { name: 'no id' },
      ]),
    );
    const views = loadSavedViews('users');
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      id: 'a',
      name: 'Admins',
      q: '',
      filters: [{ col: 'role', op: '', value: 'admin' }],
      order: 'desc',
      hiddenCols: [],
      pageSize: 0,
    });
  });

  it('drops filters with an operator the filter builder does not support', () => {
    localStorage.setItem(
      savedViewsKey('users'),
      JSON.stringify([
        {
          id: 'a',
          name: 'Tampered',
          filters: [
            { col: 'role', op: '_like', value: 'adm' },
            { col: 'role', op: '_regex', value: '.*' },
            { col: 'role', op: '; drop', value: 'x' },
            { col: 'email', op: '_isnull', value: 'maybe' },
            { col: 'email', op: '_isnull', value: 'false' },
          ],
        },
      ]),
    );
    expect(loadSavedViews('users')[0]?.filters).toEqual([
      { col: 'role', op: '_like', value: 'adm' },
      { col: 'email', op: '_isnull', value: 'false' },
    ]);
  });

  it('is keyed per resource', () => {
    localStorage.setItem(savedViewsKey('users'), JSON.stringify([{ id: 'a', name: 'A' }]));
    expect(loadSavedViews('orders')).toEqual([]);
  });

  it('returns no views when storage is unreadable or corrupt', () => {
    localStorage.setItem(savedViewsKey('users'), '{not json');
    expect(loadSavedViews('users')).toEqual([]);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadSavedViews('users')).toEqual([]);
  });
});

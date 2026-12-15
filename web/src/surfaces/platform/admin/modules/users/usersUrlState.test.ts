import { describe, expect, it } from 'vitest';
import {
  EMPTY_ACCOUNT_FILTERS,
  filtersFromParams,
  filtersToPatch,
  listParamsFor,
  pageFromParams,
  patchChangesParams,
  sortForTable,
  sortFromOption,
  sortFromParams,
  sortOptionValue,
  tableSortFor,
} from './usersUrlState';

describe('usersUrlState', () => {
  it('reads filters, ignoring malformed values', () => {
    const params = new URLSearchParams(
      'q=+ada+&status=deleted&staff=1&joined_after=2026-01-01&joined_before=nope&plan=pro',
    );
    expect(filtersFromParams(params)).toEqual({
      q: 'ada',
      plan: 'pro',
      accountStatus: '',
      adminsOnly: true,
      joinedAfter: '2026-01-01',
      joinedBefore: '',
    });
  });

  it('keeps old ?email= links working as a search', () => {
    expect(filtersFromParams(new URLSearchParams('email=ada@')).q).toBe('ada@');
    expect(filtersToPatch({ ...EMPTY_ACCOUNT_FILTERS, q: 'ada' })).toMatchObject({
      q: 'ada',
      email: null,
    });
  });

  it('round-trips sort between the URL, the menu and the table', () => {
    expect(sortFromParams(new URLSearchParams('sort=email'))).toEqual({
      sort: 'email',
      dir: 'asc',
    });
    expect(sortFromParams(new URLSearchParams('sort=created_at'))).toEqual({
      sort: 'created_at',
      dir: 'desc',
    });
    expect(sortFromParams(new URLSearchParams('sort=password_hash'))).toBeNull();
    expect(sortOptionValue(null)).toBe('');
    expect(sortOptionValue({ sort: 'created_at', dir: 'desc' })).toBe('');
    expect(sortFromOption('email:desc')).toEqual({ sort: 'email', dir: 'desc' });
    expect(sortFromOption('')).toBeNull();
    expect(tableSortFor({ sort: 'display_name', dir: 'asc' })).toEqual({
      id: 'user',
      direction: 'asc',
    });
    expect(tableSortFor({ sort: 'email', dir: 'asc' })).toBeNull();
    expect(sortForTable({ id: 'joined', direction: 'asc' })).toEqual({
      sort: 'created_at',
      dir: 'asc',
    });
  });

  it('pages are 1-based in the URL', () => {
    expect(pageFromParams(new URLSearchParams(''))).toBe(0);
    expect(pageFromParams(new URLSearchParams('page=3'))).toBe(2);
    expect(pageFromParams(new URLSearchParams('page=-1'))).toBe(0);
  });

  it('builds list params without empty keys', () => {
    expect(listParamsFor(EMPTY_ACCOUNT_FILTERS, null)).toEqual({});
  });

  it('tells whether a patch would change the URL', () => {
    const current = new URLSearchParams('q=ada&plan=pro');
    expect(patchChangesParams(current, { q: 'ada', plan: 'pro', status: null }, true)).toBe(false);
    expect(patchChangesParams(current, { q: 'grace' }, true)).toBe(true);
    expect(patchChangesParams(current, { plan: null }, true)).toBe(true);
    expect(patchChangesParams(new URLSearchParams('q=ada&page=2'), { q: 'ada' }, true)).toBe(true);
  });
});

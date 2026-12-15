import { describe, expect, it } from 'vitest';
import { auditActionTone, auditRecordHref, diffAuditSnapshots } from './auditPresentation';

describe('auditActionTone', () => {
  it.each([
    ['delete', 'bad'],
    ['orbit.comment.delete', 'bad'],
    ['anonymize', 'bad'],
    ['refund', 'bad'],
    ['create', 'good'],
    ['publish', 'good'],
    ['unpublish', 'neutral'],
    ['update', 'neutral'],
  ])('%s → %s', (action, tone) => {
    expect(auditActionTone(action)).toBe(tone);
  });
});

describe('auditRecordHref', () => {
  const tables = new Set(['courses']);
  it('links records to the module that owns them', () => {
    expect(auditRecordHref('profiles', 'abc', tables)).toBe('/admin/users?open=abc');
    expect(auditRecordHref('feature_flags', 'a,b', tables)).toBe('/admin/flags');
    expect(auditRecordHref('product_feedback', '9', tables)).toBe('/admin/feedback?open=9');
    expect(auditRecordHref('courses', 'c 1', tables)).toBe(
      '/admin/data?resource=courses&open=c%201',
    );
  });
  it('does not link a feature that is not an explorer table', () => {
    expect(auditRecordHref('billing', '1', tables)).toBeNull();
    expect(auditRecordHref('profiles', null, tables)).toBeNull();
  });
});

describe('diffAuditSnapshots', () => {
  it('marks changed, added, removed and same keys', () => {
    const diff = diffAuditSnapshots(
      { name: 'a', role: 'user', gone: 1, nested: { x: 1, y: 2 } },
      { name: 'b', role: 'user', fresh: true, nested: { y: 2, x: 1 } },
    );
    expect(diff.kind).toBe('object');
    if (diff.kind !== 'object') return;
    expect(Object.fromEntries(diff.rows.map((r) => [r.key, r.status]))).toEqual({
      fresh: 'added',
      gone: 'removed',
      name: 'changed',
      nested: 'same',
      role: 'same',
    });
  });

  it('diffs a create against an absent snapshot by key', () => {
    const diff = diffAuditSnapshots(null, { id: 1 });
    expect(diff).toEqual({
      kind: 'object',
      rows: [{ key: 'id', before: undefined, after: 1, status: 'added' }],
    });
  });

  it('falls back to raw for non-objects and reports no snapshot', () => {
    expect(diffAuditSnapshots([1], [2]).kind).toBe('raw');
    expect(diffAuditSnapshots('on', { a: 1 }).kind).toBe('raw');
    expect(diffAuditSnapshots(null, null).kind).toBe('none');
  });
});

describe('auditRecordHref gating', () => {
  it('falls back to the explorer, then to no link, when a module is refused', () => {
    const tables = new Set(['profiles']);
    const dbOnly = (id: string) => id === 'database';
    expect(auditRecordHref('profiles', 'p', tables, dbOnly)).toBe(
      '/admin/data?resource=profiles&open=p',
    );
    expect(auditRecordHref('product_feedback', '9', tables, dbOnly)).toBeNull();
    expect(auditRecordHref('feature_flags', 'k', tables, dbOnly)).toBeNull();
    expect(auditRecordHref('profiles', 'p', tables, () => false)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { ROLE_CATEGORIES, isRoleCategory, roleLabel, type RoleCategory } from './roleVocabulary';

describe('Jobs role vocabulary exposed to the host', () => {
  it('recognizes and names every category in the installed vocabulary', () => {
    for (const category of ROLE_CATEGORIES) {
      const id: RoleCategory = category;
      expect(isRoleCategory(id)).toBe(true);
      expect(roleLabel(id)).not.toBe(roleLabel('unknown-category'));
    }
  });

  it('rejects unknown and missing categories with a readable fallback', () => {
    expect(isRoleCategory('unknown-category')).toBe(false);
    expect(isRoleCategory(undefined)).toBe(false);
    expect(roleLabel('unknown-category')).toBe('Not a tech role');
  });
});

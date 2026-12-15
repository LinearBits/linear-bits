import { describe, expect, it } from 'vitest';
import { singularLabel } from './dataUi';

describe('singularLabel', () => {
  it('drops a plain plural s', () => {
    expect(singularLabel('Users')).toBe('User');
    expect(singularLabel('Widgets')).toBe('Widget');
  });

  // The old `replace(/s$/, '')` produced "Matche", "Canvase" and "Categorie".
  it('handles -es and -ies plurals', () => {
    expect(singularLabel('Matches')).toBe('Match');
    expect(singularLabel('Canvases')).toBe('Canvas');
    expect(singularLabel('Categories')).toBe('Category');
    expect(singularLabel('Boxes')).toBe('Box');
    expect(singularLabel('Wishes')).toBe('Wish');
    expect(singularLabel('Courses')).toBe('Course');
  });

  it('leaves a label that is not a plural alone', () => {
    expect(singularLabel('Progress')).toBe('Progress');
    expect(singularLabel('Record')).toBe('Record');
    expect(singularLabel('')).toBe('');
  });
});

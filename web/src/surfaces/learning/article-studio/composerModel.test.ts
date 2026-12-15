import { describe, expect, it } from 'vitest';
import { createStarterArticleDraft, editorJsonToDoc } from './articleDrafts';
import {
  type ComposerFields,
  compileComposerArticle,
  composerSnapshot,
  fieldsFromArticle,
  saveConflictOf,
} from './composerModel';

function compile(fields: ComposerFields) {
  return compileComposerArticle(fields, {
    doc: editorJsonToDoc(fields.editorJson),
    scenes: [],
    readingMinutes: 4,
    fallbackSlug: 'article-abc123',
    today: '2026-12-01',
  });
}

describe('composer fields', () => {
  it('reads an article into fields and snapshots them by value', () => {
    const draft = createStarterArticleDraft({ slug: 'road', title: 'The road' });
    const fields = fieldsFromArticle(draft);
    expect(fields.tagsInput).toBe(draft.tags.join(', '));
    expect(composerSnapshot(fields)).toBe(composerSnapshot(fieldsFromArticle(draft)));
    expect(composerSnapshot({ ...fields, dek: `${fields.dek}!` })).not.toBe(
      composerSnapshot(fields),
    );
  });

  it('fills empty fields with house filler and keeps the library path free', () => {
    const fields: ComposerFields = {
      ...fieldsFromArticle(createStarterArticleDraft()),
      title: '  ',
      slug: 'library',
      dek: '',
      category: '',
      date: '',
      tagsInput: ' , ',
      coverSrc: '',
      coverLead: 'tya',
      coverSupport: ['tya', 'ness'],
      coverGlimpses: [1, 9],
      video: '  ',
    };
    const article = compile(fields);
    expect(article.slug).toBe('library-article');
    expect(article.title).toBe('Untitled Studio Article');
    expect(article.dek).toBe('Working draft in Articles Studio.');
    expect(article.category).toBe('Memory science');
    expect(article.date).toBe('2026-12-01');
    expect(article.tags).toEqual(['memory']);
    expect(article.cover.support).toEqual(['ness']);
    expect(article.cover.glimpses).toEqual([]);
    expect(article.hero.src).toBe(article.cover.src);
    expect(article.video).toBeNull();
    expect(article.readingMinutes).toBe(4);
  });

  it('falls back to a generated slug when the title has nothing to slug', () => {
    const fields = { ...fieldsFromArticle(createStarterArticleDraft()), slug: '', title: '!!!' };
    expect(compile(fields).slug).toBe('article-abc123');
  });
});

describe('saveConflictOf', () => {
  it('recognises the studio conflict error by name', () => {
    const error = Object.assign(new Error('moved on'), {
      name: 'StudioArticleConflictError',
      slug: 'road',
      serverUpdatedAt: '2026-11-30T10:00:00Z',
    });
    expect(saveConflictOf(error)).toEqual({
      slug: 'road',
      serverUpdatedAt: '2026-11-30T10:00:00Z',
    });
    expect(saveConflictOf(Object.assign(error, { serverUpdatedAt: '' }))?.serverUpdatedAt).toBe(
      null,
    );
  });

  it('ignores other errors and a conflict with no slug', () => {
    expect(saveConflictOf(new Error('offline'))).toBeNull();
    expect(saveConflictOf('StudioArticleConflictError')).toBeNull();
    expect(
      saveConflictOf(Object.assign(new Error('x'), { name: 'StudioArticleConflictError' })),
    ).toBeNull();
  });
});

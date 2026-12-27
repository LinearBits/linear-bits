import { describe, expect, it } from 'vitest';
import {
  resolveTemplateValues,
  plainTemplateValues,
  templateProblems,
  templateStrings,
  templateVariables,
} from '@linearbits/shared/templates';
import { evaluateArticleContract } from '../articleContractChecks';
import { ARTICLE_BLOCK, docToArticleBlocks, htmlToPlainText } from '../articleDocFormat';
import { createStarterArticleDraft } from '../articleDraftTemplates';
import { ARTICLE_TEMPLATE_CATEGORIES, ARTICLE_TEMPLATES } from '../articleStarterTemplates';
import { articleBody, editorJsonToDoc } from '../articleSerialization';
import { compileComposerArticle, type ComposerFields } from '../composerModel';
import type { Article } from '../types';
import {
  articleFieldsFromTemplate,
  articleTemplateFields,
  articleTemplateOutline,
  articleTemplateVariables,
  fillableArticleTemplate,
  keepArticleParts,
  wholeArticlePayload,
  type ArticleTemplate,
} from './articleTemplateModel';

function compile(fields: ComposerFields): Article {
  const doc = editorJsonToDoc(fields.editorJson);
  return compileComposerArticle(fields, {
    doc,
    scenes: [...docToArticleBlocks(doc).scenes.values()],
    readingMinutes: 4,
    fallbackSlug: 'article-test',
    today: '2026-12-26',
  });
}

/** Every field answered with its own example, as a writer would. */
function exampleValues(template: ArticleTemplate, typed: Record<string, string> = {}) {
  const variables = templateVariables(fillableArticleTemplate(template));
  const examples = Object.fromEntries(
    variables.flatMap((variable) =>
      variable.placeholder ? [[variable.key, variable.placeholder]] : [],
    ),
  );
  return plainTemplateValues(
    resolveTemplateValues({ variables, typed: { ...examples, ...typed } }),
  );
}

describe('article structures', () => {
  it('has unique ids in known groups', () => {
    const ids = ARTICLE_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(11);
    const groups = new Set(ARTICLE_TEMPLATE_CATEGORIES.map((category) => category.id));
    for (const template of ARTICLE_TEMPLATES) expect(groups).toContain(template.category);
  });

  it.each(ARTICLE_TEMPLATES.map((template) => [template.id, template] as const))(
    '%s follows the authoring contract at every level',
    (_id, template) => {
      expect(templateProblems(template.payload)).toEqual([]);
      for (const level of ['beginner', 'intermediate', 'advanced']) {
        const article = compile(
          articleFieldsFromTemplate(template, exampleValues(template, { level })),
        );
        const report = evaluateArticleContract(article);
        expect(report.checks.filter((check) => !check.ok)).toEqual([]);
        const words = templateStrings(article).join('\n');
        expect(words.match(/\{\{.*|\[\[.*|.*—.*/g)).toBeNull();
      }
    },
  );

  it.each(ARTICLE_TEMPLATES.map((template) => [template.id, template] as const))(
    '%s asks for a source when none was given, and nothing else',
    (_id, template) => {
      const article = compile(
        articleFieldsFromTemplate(template, exampleValues(template, { source: '' })),
      );
      const failed = evaluateArticleContract(article).checks.filter((check) => !check.ok);
      expect(failed.map((check) => check.id)).toEqual(['sources']);
      expect(article.doc.blocks.some((block) => block.type === ARTICLE_BLOCK.SOURCES)).toBe(false);
    },
  );

  it.each(ARTICLE_TEMPLATES.map((template) => [template.id, template] as const))(
    '%s gives each section one room of its own and ends with a recall test',
    (_id, template) => {
      const article = compile(articleFieldsFromTemplate(template, exampleValues(template)));
      const { blocks } = articleBody(article);
      const headings = blocks.filter((block) => block.kind === 'heading');
      const scenes = blocks.filter((block) => block.kind === 'scene');
      expect(scenes.map((scene) => scene.sectionId)).toEqual(headings.map((heading) => heading.id));
      expect(new Set(scenes.map((scene) => scene.room)).size).toBe(scenes.length);
      for (const scene of scenes) {
        expect(scene.probe).toMatch(/\?$/);
        expect(scene.action).toMatch(/^[a-z].*\.$/);
        expect(scene.connection.length).toBeGreaterThan(20);
        expect(Boolean(scene.supportCast)).toBe(Boolean(scene.interaction));
      }
      const tones = blocks.flatMap((block) => (block.kind === 'callout' ? [block.tone] : []));
      expect(tones[0]).toBe('key');
      expect(tones.slice(-2)).toEqual(['summary', 'try']);
    },
  );

  it('keeps typed markup as text and leaves code alone', () => {
    const template: ArticleTemplate = {
      id: 't',
      title: 'T',
      payload: {
        title: '{{concept}}',
        blocks: [
          { type: 'heading-2', content: 'About {{concept}}' },
          { type: 'code', content: 'rows[[0]] = {{1, 2}}', props: { language: 'python' } },
          { type: 'paragraph', content: '{{#if audience}}For {{audience}}.{{/if}}' },
        ],
      },
    };
    const fields = articleFieldsFromTemplate(template, { concept: '<b>B & C</b>' });
    expect(fields.title).toBe('<b>B & C</b>');
    const doc = editorJsonToDoc(fields.editorJson);
    expect(doc.blocks.map((block) => block.type)).toEqual(['heading-2', 'code']);
    expect(htmlToPlainText(doc.blocks[0]!.content)).toBe('About <b>B & C</b>');
    expect(doc.blocks[1]!.content).toBe('rows[[0]] = {{1, 2}}');
    expect(templateVariables(fillableArticleTemplate(template)).map((item) => item.key)).toEqual([
      'concept',
      'audience',
    ]);
  });
});

describe('an article kept as a template', () => {
  const article = createStarterArticleDraft({ title: 'Why {{concept}} matters', tags: ['a', 'b'] });

  it('keeps the parts that were picked and drops the rest', () => {
    const outline = keepArticleParts(wholeArticlePayload(article), new Set(['outline', 'shelf']));
    expect(outline.title).toBeUndefined();
    expect(outline.tags).toBe('a, b');
    expect(outline.blocks?.map((block) => block.type)).toEqual(['heading-2', 'article-scene']);
    expect(outline.blocks?.[1]?.props).not.toHaveProperty('stop');
    expect(articleTemplateOutline(outline)).toEqual([
      { heading: 'The core mechanism', room: 'Turnstile hall' },
    ]);
  });

  it('offers what the article has, and leaves out body text that is too long', () => {
    const short = articleTemplateFields(wholeArticlePayload(article));
    expect(short.map((field) => [field.key, field.keep])).toEqual([
      ['outline', true],
      ['body', true],
      ['shelf', true],
      ['cast', true],
      ['title', false],
      ['arc', false],
      ['cover', false],
      ['sources', false],
    ]);
    expect(short[0]?.display).toBe('1 section, 1 room');
    const long = articleTemplateFields({
      ...wholeArticlePayload(article),
      blocks: [{ type: 'paragraph', content: 'word '.repeat(6000) }],
    });
    expect(long.find((field) => field.key === 'body')).toMatchObject({
      keep: false,
      display: '6,000 words, too long to keep',
    });
  });

  it('comes back as the same body, with the writer’s own variables filled', () => {
    const payload = keepArticleParts(
      wholeArticlePayload(article),
      new Set(['title', 'outline', 'body', 'arc', 'shelf', 'cast', 'cover', 'sources']),
    );
    const variables = articleTemplateVariables(payload);
    expect(variables.map((item) => item.label)).toEqual(['Concept']);
    const next = compile(
      articleFieldsFromTemplate(
        { id: 'mine', title: 'Mine', payload, variables },
        { concept: 'recall' },
      ),
    );
    expect(next.title).toBe('Why recall matters');
    expect(next.slug).toBe('why-recall-matters');
    expect(next.question).toBe(article.question);
    expect(articleBody(next).sources).toEqual(articleBody(article).sources);
    expect(articleBody(next).blocks.map((block) => block.kind)).toEqual(
      articleBody(article).blocks.map((block) => block.kind),
    );
  });
});

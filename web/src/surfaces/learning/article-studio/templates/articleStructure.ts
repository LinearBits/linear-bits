import type { TemplateVariable } from '@linearbits/shared/templates';
import {
  ARTICLE_BLOCK,
  type ArticleCalloutTone,
  type ArticleSceneBlock,
} from '../articleDocFormat';
import { createDefaultSceneStop } from '../articleDraftTemplates';
import type { ArticleTemplate, ArticleTemplateBlock } from './articleTemplateModel';

type Cast = ArticleSceneBlock['cast'];

interface Room {
  readonly name: string;
  readonly setting: ArticleSceneBlock['setting'];
  readonly cast: Cast;
  readonly with?: Cast;
  /** What the pair does to each other's objects. Set with `with`. */
  readonly interaction?: string;
  /** Reads after the actor's name: "drops one brass ball into the machine." */
  readonly action: string;
  readonly probe: string;
  readonly meaning: string;
  /** What this room hands to the next one. */
  readonly next: string;
}

interface Section {
  readonly heading: string;
  readonly room: Room;
  /**
   * Paragraphs, already HTML. `- ` starts a bullet, `1. ` a numbered line and
   * `~ ` a note to the writer, which is set in italics so it is easy to replace.
   */
  readonly body: readonly (string | ArticleTemplateBlock)[];
}

export interface Structure {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly when: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly variables: readonly TemplateVariable[];
  readonly article: {
    readonly title: string;
    readonly dek: string;
    readonly question: string;
    readonly bigIdea: string;
    readonly category: string;
    readonly tags: string;
    readonly lead: Cast;
    readonly support: readonly Cast[];
  };
  readonly hook: readonly string[];
  readonly shortAnswer: string;
  readonly sections: readonly Section[];
  readonly remember: readonly string[];
  readonly tryIt: string;
}

const ART = createDefaultSceneStop(1).art;

export function callout(
  tone: ArticleCalloutTone,
  title: string,
  content: string,
  items: readonly string[] = [],
): ArticleTemplateBlock {
  return {
    type: ARTICLE_BLOCK.HOUSE_CALLOUT,
    content,
    props: {
      tone,
      title,
      items,
      ...(tone === 'summary' ? { anchorId: 'what-to-remember' } : {}),
    },
  };
}

export function code(language: string, lines: readonly string[]): ArticleTemplateBlock {
  return { type: ARTICLE_BLOCK.CODE, content: lines.join('\n'), props: { language } };
}

function textBlock(line: string): ArticleTemplateBlock {
  if (line.startsWith('- ')) return { type: ARTICLE_BLOCK.BULLET_LIST, content: line.slice(2) };
  if (/^\d+\. /.test(line)) {
    return { type: ARTICLE_BLOCK.NUMBERED_LIST, content: line.replace(/^\d+\. /, '') };
  }
  if (line.startsWith('~ ')) {
    return { type: ARTICLE_BLOCK.PARAGRAPH, content: `<em>${line.slice(2)}</em>` };
  }
  return { type: ARTICLE_BLOCK.PARAGRAPH, content: line };
}

function roomBlock(room: Room, beat: string): ArticleTemplateBlock {
  return {
    type: ARTICLE_BLOCK.SCENE,
    content: '',
    props: {
      room: room.name,
      setting: room.setting,
      cast: room.cast,
      ...(room.with && room.interaction
        ? { supportCast: room.with, interaction: room.interaction }
        : {}),
      art: ART,
      action: room.action,
      probe: room.probe,
      meaning: room.meaning,
      beat,
      connection: room.next,
    },
  };
}

/** A structure as a template: the same block document the composer edits. */
export function articleStructure(structure: Structure): ArticleTemplate {
  const { article, hook, shortAnswer, sections, remember, tryIt, ...card } = structure;
  const blocks: ArticleTemplateBlock[] = [
    ...hook.map(textBlock),
    callout('key', 'The short answer', shortAnswer),
    ...sections.flatMap((section) => [
      { type: ARTICLE_BLOCK.HEADING_2, content: section.heading },
      roomBlock(section.room, section.heading),
      ...section.body.map((item) => (typeof item === 'string' ? textBlock(item) : item)),
    ]),
    callout('summary', 'What to remember', '', remember),
    callout('try', 'Try this today', tryIt),
    { type: ARTICLE_BLOCK.SOURCES, content: '', props: { items: ['{{source}}'] } },
  ];
  return { ...card, payload: { ...article, blocks } };
}

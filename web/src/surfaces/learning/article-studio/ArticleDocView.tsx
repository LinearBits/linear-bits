import { memo, useMemo } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import {
  ARTICLE_BLOCK,
  type CompiledArticleDoc,
  docToArticleBlocks,
  htmlToPlainText,
  htmlToSpans,
} from './articleDocFormat';
import { ArticleBoundary } from './ArticleBoundary';
import { Callout, CodeFigure, Figure, HeadingAnchor, Html, Inline } from './ArticleDocParts';
import { ArticleScene } from './ArticleScene';
import { SimulatorUnitView } from './SimulatorUnitView';
import { DEFAULT_SIMULATOR_ID } from './simulatorStack';
import type { ArticleDoc, ArticleDocBlock } from './types';

const LIST_TYPES = new Set<string>([
  ARTICLE_BLOCK.BULLET_LIST,
  ARTICLE_BLOCK.NUMBERED_LIST,
  ARTICLE_BLOCK.CHECK_LIST,
]);

type Group =
  | { kind: 'block'; block: ArticleDocBlock }
  | { kind: 'list'; type: string; blocks: ArticleDocBlock[] };

function groupBlocks(blocks: readonly ArticleDocBlock[]): Group[] {
  const groups: Group[] = [];
  for (const block of blocks) {
    if (LIST_TYPES.has(block.type)) {
      const last = groups[groups.length - 1];
      if (last && last.kind === 'list' && last.type === block.type) last.blocks.push(block);
      else groups.push({ kind: 'list', type: block.type, blocks: [block] });
    } else {
      groups.push({ kind: 'block', block });
    }
  }
  return groups;
}

function DocBlock({
  block,
  compiled,
  recallMode,
  lead,
}: {
  block: ArticleDocBlock;
  compiled: CompiledArticleDoc;
  recallMode: boolean;
  lead: boolean;
}) {
  switch (block.type) {
    case ARTICLE_BLOCK.HEADING_1:
    case ARTICLE_BLOCK.HEADING_2:
    case ARTICLE_BLOCK.HEADING_3: {
      const id = compiled.anchors.get(block.id) ?? block.id;
      const text = htmlToPlainText(block.content);
      if (!text) return null;
      const Tag = block.type === ARTICLE_BLOCK.HEADING_3 ? 'h3' : 'h2';
      return (
        <Tag id={id} className="article-doc__heading">
          <span>{text}</span>
          <HeadingAnchor id={id} label={text} />
        </Tag>
      );
    }
    case ARTICLE_BLOCK.SCENE: {
      const scene = compiled.scenes.get(block.id);
      if (!scene) return null;
      return (
        <ArticleBoundary what="this memory room" resetKeys={[scene, recallMode]}>
          <ArticleScene
            key={`${scene.locus}-${recallMode}`}
            scene={scene}
            recallMode={recallMode}
          />
        </ArticleBoundary>
      );
    }
    case ARTICLE_BLOCK.HOUSE_CALLOUT:
    case ARTICLE_BLOCK.CALLOUT:
      return <Callout block={block} id={compiled.anchors.get(block.id) ?? block.id} />;
    case ARTICLE_BLOCK.QUOTE:
      return (
        <blockquote className="article-doc__quote">
          <Html html={block.content} />
        </blockquote>
      );
    case ARTICLE_BLOCK.DIVIDER:
      return <hr className="article-doc__divider" />;
    case ARTICLE_BLOCK.IMAGE:
      return <Figure block={block} />;
    case ARTICLE_BLOCK.SIMULATOR: {
      const simulatorId =
        typeof block.props?.simulatorId === 'string' && block.props.simulatorId.trim()
          ? block.props.simulatorId.trim()
          : DEFAULT_SIMULATOR_ID;
      const title =
        typeof block.props?.title === 'string' && block.props.title.trim()
          ? block.props.title.trim()
          : undefined;
      const caption =
        (typeof block.props?.caption === 'string' && block.props.caption.trim()) ||
        htmlToPlainText(block.content) ||
        undefined;
      return (
        <ArticleBoundary what="this simulator" resetKeys={[simulatorId]}>
          <SimulatorUnitView
            simulatorId={simulatorId}
            customTitle={title}
            caption={caption}
            surface="reader"
          />
        </ArticleBoundary>
      );
    }
    case ARTICLE_BLOCK.CODE:
      return <CodeFigure block={block} />;
    case ARTICLE_BLOCK.TOGGLE: {
      const body = typeof block.props?.body === 'string' ? block.props.body : '';
      return (
        <details className="article-doc__toggle">
          <summary>
            <ChevronRightIcon size={16} aria-hidden="true" />
            <Html html={block.content} />
          </summary>
          {body
            .split(/\n+/)
            .filter((line) => line.trim())
            .map((line, i) => (
              <p key={i}>{line}</p>
            ))}
        </details>
      );
    }
    case ARTICLE_BLOCK.SOURCES: {
      const items = Array.isArray(block.props?.items)
        ? (block.props.items as unknown[]).filter(
            (item): item is string => typeof item === 'string',
          )
        : [];
      if (!items.length) return null;
      return (
        <section className="article-doc__sources" aria-labelledby={`${block.id}-title`}>
          <h2 id={`${block.id}-title`}>Sources</h2>
          <ol>
            {items.map((item, index) => (
              <li key={index}>
                <Html html={item} />
              </li>
            ))}
          </ol>
        </section>
      );
    }
    default: {
      const spans = htmlToSpans(block.content);
      if (!spans.length) return null;
      return (
        <p className={lead ? 'article-doc__lede' : undefined}>
          <Inline spans={spans} />
        </p>
      );
    }
  }
}

/**
 * An article's block document, as the reader sees it. The same blocks the
 * Studio's block editor edits, rendered for reading: rooms ask for an inference
 * before they explain themselves, headings carry a copyable link, figures open
 * full size, and code can be copied. Recall mode keeps only the rooms.
 */
export const ArticleDocView = memo(function ArticleDocView({
  doc,
  recallMode = false,
}: {
  doc: ArticleDoc;
  recallMode?: boolean;
}) {
  const compiled = useMemo(() => docToArticleBlocks(doc), [doc]);
  const groups = useMemo(
    () =>
      groupBlocks(
        recallMode ? doc.blocks.filter((block) => block.type === ARTICLE_BLOCK.SCENE) : doc.blocks,
      ),
    [doc, recallMode],
  );
  // A drop cap needs a paragraph long enough to wrap around it; a one-line opener gets none.
  const ledeId = useMemo(() => {
    const first = doc.blocks.find((block) => block.type === ARTICLE_BLOCK.PARAGRAPH);
    return first && htmlToPlainText(first.content).length >= 160 ? first.id : undefined;
  }, [doc]);
  return (
    <>
      {groups.map((group) => {
        if (group.kind === 'list') {
          const items = group.blocks.map((block) => {
            const checked =
              group.type === ARTICLE_BLOCK.CHECK_LIST && block.props?.checked === true;
            return (
              <li
                key={block.id}
                {...(group.type === ARTICLE_BLOCK.CHECK_LIST ? { 'data-checked': checked } : {})}
              >
                <Html html={block.content} />
              </li>
            );
          });
          const key = group.blocks[0]!.id;
          return group.type === ARTICLE_BLOCK.NUMBERED_LIST ? (
            <ol key={key}>{items}</ol>
          ) : (
            <ul
              key={key}
              className={
                group.type === ARTICLE_BLOCK.CHECK_LIST ? 'article-doc__checks' : undefined
              }
            >
              {items}
            </ul>
          );
        }
        return (
          <DocBlock
            key={group.block.id}
            block={group.block}
            compiled={compiled}
            recallMode={recallMode}
            lead={group.block.id === ledeId}
          />
        );
      })}
    </>
  );
});

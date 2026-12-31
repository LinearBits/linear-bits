import { memo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { CheckIcon } from 'lucide-react';
import type { Block } from '@/components/shared/tiptapBlockCompat';
import { SimulatorUnitView } from '@/surfaces/learning/article-studio/SimulatorUnitView';
import type { IdeaNote } from './ideaBoardDocument';
import {
  decodeDocEntities,
  docBlockProp,
  docBlockText,
  docHeadingLevel,
  docImageSrc,
  docIsEmpty,
  docStringProp,
  sanitizeInline,
} from './ideaDocModel';

const LIST_TYPES = new Set(['bullet-list', 'numbered-list', 'check-list', 'toggle']);

function Inline({
  html,
  className,
  as: Tag = 'p',
}: {
  html: string;
  className: string;
  as?: 'p' | 'h1' | 'h2' | 'h3' | 'li' | 'span';
}) {
  // Sanitised to inline marks only; the editor already writes a restricted subset.
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: sanitizeInline(html) }} />;
}

export interface DocPreviewProps {
  note: IdeaNote;
  blocks: Block[];
  canEdit: boolean;
  onToggle: (block: Block) => void;
}

function CheckItem({
  block,
  canEdit,
  onToggle,
}: {
  block: Block;
  canEdit: boolean;
  onToggle: (block: Block) => void;
}) {
  const checked = docBlockProp(block, 'checked') === true;
  const toggle = (event: MouseEvent | KeyboardEvent) => {
    event.stopPropagation();
    if (!canEdit) return;
    onToggle(block);
  };
  return (
    <li className="idea-doc__check" data-checked={checked || undefined}>
      <div
        role="checkbox"
        aria-checked={checked}
        aria-label={docBlockText(block.content) || 'Checklist item'}
        tabIndex={canEdit ? 0 : -1}
        className="idea-doc__box"
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            toggle(event);
          }
        }}
      >
        {checked ? <CheckIcon size={10} strokeWidth={3} aria-hidden /> : null}
      </div>
      <Inline as="span" className="idea-doc__check-text" html={block.content || ''} />
    </li>
  );
}

function renderBlock(block: Block) {
  const level = docHeadingLevel(block.type);
  if (level) {
    const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
    return (
      <Inline
        key={block.id}
        as={Tag}
        className={`idea-doc__h idea-doc__h${level}`}
        html={block.content || ''}
      />
    );
  }
  switch (block.type) {
    case 'quote':
      return (
        <blockquote key={block.id} className="idea-doc__quote">
          <Inline as="p" className="idea-doc__p" html={block.content || ''} />
        </blockquote>
      );
    case 'callout':
      return (
        <div
          key={block.id}
          className="idea-doc__callout"
          data-tone={docStringProp(block, 'type') || 'info'}
        >
          <Inline as="p" className="idea-doc__p" html={block.content || ''} />
        </div>
      );
    case 'code':
      return (
        <pre
          key={block.id}
          className="idea-doc__code"
          data-lang={docStringProp(block, 'language') || undefined}
        >
          {decodeDocEntities(block.content || '')}
        </pre>
      );
    case 'divider':
      return <hr key={block.id} className="idea-doc__hr" />;
    case 'image': {
      const src = docImageSrc(block);
      if (!src) return null;
      return (
        <figure key={block.id} className="idea-doc__figure">
          <img
            className="idea-doc__img"
            src={src}
            alt={docStringProp(block, 'alt') || docStringProp(block, 'caption') || ''}
            draggable={false}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          {docStringProp(block, 'caption') ? (
            <figcaption className="idea-doc__caption">{docStringProp(block, 'caption')}</figcaption>
          ) : null}
        </figure>
      );
    }
    case 'article-simulator': {
      const simId = docStringProp(block, 'simulatorId') || 'anomaly-z-score';
      return (
        <div
          key={block.id}
          className="idea-doc__simulator"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <SimulatorUnitView
            simulatorId={simId}
            customTitle={docStringProp(block, 'title') || undefined}
            caption={docStringProp(block, 'caption') || undefined}
            surface="canvas"
            compact
          />
        </div>
      );
    }
    default: {
      const text = docBlockText(block.content);
      if (!text) return <p key={block.id} className="idea-doc__p idea-doc__p--blank" aria-hidden />;
      return <Inline key={block.id} as="p" className="idea-doc__p" html={block.content || ''} />;
    }
  }
}

function renderList(blocks: Block[], props: DocPreviewProps) {
  const type = blocks[0]!.type;
  const key = `list-${blocks[0]!.id}`;
  if (type === 'check-list')
    return (
      <ul key={key} className="idea-doc__list idea-doc__list--check">
        {blocks.map((block) => (
          <CheckItem
            key={block.id}
            block={block}
            canEdit={props.canEdit}
            onToggle={props.onToggle}
          />
        ))}
      </ul>
    );
  const Tag = type === 'numbered-list' ? 'ol' : 'ul';
  return (
    <Tag
      key={key}
      className={`idea-doc__list idea-doc__list--${type === 'numbered-list' ? 'number' : 'bullet'}`}
    >
      {blocks.map((block) => (
        <Inline key={block.id} as="li" className="idea-doc__li" html={block.content || ''} />
      ))}
    </Tag>
  );
}

export const DocPreview = memo(function DocPreview(props: DocPreviewProps) {
  const { note, blocks, canEdit } = props;
  if (docIsEmpty(blocks))
    return (
      <div className="idea-doc__page idea-doc__page--empty">
        <p className="idea-doc__empty">
          {canEdit ? 'Double-click or press Enter to write' : 'No content yet.'}
        </p>
      </div>
    );
  const nodes: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    if (LIST_TYPES.has(block.type)) {
      const run = [block];
      while (i + 1 < blocks.length && blocks[i + 1]!.type === block.type) run.push(blocks[++i]!);
      nodes.push(renderList(run, props));
      continue;
    }
    nodes.push(renderBlock(block));
  }
  return (
    <div className="idea-doc__page" aria-label={`${note.title || 'Untitled page'} — page`}>
      {nodes}
    </div>
  );
});

import { useMemo, useState } from 'react';
import { RecordTemplateDialog } from '@linearbits/shared/templates/ui';
import { useToast } from '@linearbits/shared/ui/toast';
import { templateLibrary } from '@/lib/templates';
import type { Article } from '../types';
import {
  articlePayloadFits,
  articleTemplateFields,
  articleTemplateVariables,
  keepArticleParts,
  wholeArticlePayload,
  type ArticleTemplatePayload,
} from './articleTemplateModel';

export const ARTICLE_TEMPLATE_SURFACE = 'articles';

interface SaveArticleTemplateProps {
  readonly payload: ArticleTemplatePayload;
  readonly suggestedTitle: string;
  /** Changes this saved template instead of adding one. */
  readonly template?:
    | {
        readonly id: string;
        readonly description?: string | undefined;
        readonly category?: string | undefined;
      }
    | undefined;
  readonly onClose: () => void;
}

/** Name an article's structure and pick which parts the next one starts with. */
export function SaveArticleTemplate({
  payload,
  suggestedTitle,
  template,
  onClose,
}: SaveArticleTemplateProps) {
  const { push } = useToast();
  const fields = useMemo(() => {
    const found = articleTemplateFields(payload);
    // A saved template has already been trimmed, so all of it stays until it is unticked.
    return template ? found.map((field) => ({ ...field, keep: true })) : found;
  }, [payload, template]);
  return (
    <RecordTemplateDialog
      open
      onClose={onClose}
      noun="article"
      fields={fields}
      suggestedTitle={suggestedTitle}
      onSave={({ title, keys }) => {
        const kept = keepArticleParts(payload, new Set(keys));
        if (!articlePayloadFits(kept)) {
          throw new Error(
            keys.includes('body')
              ? 'This article is too long to keep whole. Turn off Body text to keep its sections and rooms.'
              : 'This is too long to keep as a template. Keep fewer parts.',
          );
        }
        const saved = templateLibrary('learn', ARTICLE_TEMPLATE_SURFACE).save({
          ...(template ?? {}),
          title,
          payload: kept,
          variables: articleTemplateVariables(kept),
        });
        push(`Saved “${saved.title}” to your templates`, 'good');
      }}
    />
  );
}

/** The open article as a template. */
export function SaveArticle({
  article,
  onClose,
}: {
  readonly article: Article;
  readonly onClose: () => void;
}) {
  // Read once: the dialog describes the article as it was when it opened.
  const [payload] = useState(() => wholeArticlePayload(article));
  return (
    <SaveArticleTemplate
      payload={payload}
      suggestedTitle={/^untitled\b/i.test(article.title) ? '' : article.title}
      onClose={onClose}
    />
  );
}

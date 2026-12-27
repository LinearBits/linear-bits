import { lazy, Suspense, useState } from 'react';
import { LayoutTemplateIcon, SaveIcon } from 'lucide-react';
import type { ComposerFields } from '../composerModel';
import { BUTTON_SMALL, PANEL_HINT } from '../composerStyles';
import type { Article } from '../types';

// The structures are long texts; neither dialog loads until it is opened.
const ArticleTemplatePicker = lazy(() =>
  import('./ArticleTemplatePicker').then((module) => ({ default: module.ArticleTemplatePicker })),
);
const SaveArticle = lazy(() =>
  import('./SaveArticleTemplate').then((module) => ({ default: module.SaveArticle })),
);

/** Start a new article from a structure, or keep the open one as a structure. */
export function ComposerTemplateActions({
  article,
  isNew,
  replaces,
  onUse,
}: {
  readonly article: Article;
  readonly isNew: boolean;
  readonly replaces: boolean;
  readonly onUse: (fields: ComposerFields, title: string) => void;
}) {
  const [open, setOpen] = useState<'pick' | 'save' | null>(null);
  const close = () => setOpen(null);
  return (
    <div
      role="group"
      aria-label="Article templates"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel px-3.5 py-2.5"
    >
      <p className={`${PANEL_HINT} m-0 me-auto min-w-0 basis-56`}>
        {isNew
          ? 'Start with the argument and its rooms laid out, or write from a blank page.'
          : 'Keep this article’s sections and rooms for the next one.'}
      </p>
      {isNew ? (
        <button tabIndex={0} type="button" className={BUTTON_SMALL} onClick={() => setOpen('pick')}>
          <LayoutTemplateIcon size={14} aria-hidden="true" />
          Start from a structure
        </button>
      ) : null}
      <button tabIndex={0} type="button" className={BUTTON_SMALL} onClick={() => setOpen('save')}>
        <SaveIcon size={14} aria-hidden="true" />
        Save as template
      </button>
      <Suspense
        fallback={
          <span role="status" className="sr-only">
            Loading templates
          </span>
        }
      >
        {open === 'pick' ? (
          <ArticleTemplatePicker onClose={close} replaces={replaces} onUse={onUse} />
        ) : null}
        {open === 'save' ? <SaveArticle article={article} onClose={close} /> : null}
      </Suspense>
    </div>
  );
}

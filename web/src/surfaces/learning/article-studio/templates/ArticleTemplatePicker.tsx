import { useMemo, useState } from 'react';
import {
  renderTemplate,
  type SavedTemplate,
  type TemplateSegment,
} from '@linearbits/shared/templates';
import { TemplateGallery, TemplateText } from '@linearbits/shared/templates/ui';
import { TemplateSteps } from '@/components/shared/TemplateSteps';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { ARTICLE_TEMPLATE_CATEGORIES, ARTICLE_TEMPLATES } from '../articleStarterTemplates';
import type { ComposerFields } from '../composerModel';
import { countOf } from '../format';
import {
  articleFieldsFromTemplate,
  articleTemplateOutline,
  fillableArticleTemplate,
  neededArticleAnswers,
  type ArticleTemplate,
  type ArticleTemplatePayload,
} from './articleTemplateModel';
import { ARTICLE_TEMPLATE_SURFACE, SaveArticleTemplate } from './SaveArticleTemplate';

const CARD_STOPS = 4;

/** The section names on a card, with the parts still to fill in as plain words. */
function OutlinePreview({ template }: { readonly template: ArticleTemplate }) {
  const stops = articleTemplateOutline(template.payload).filter((stop) => stop.heading);
  const more = stops.length - CARD_STOPS;
  if (stops.length === 0) return null;
  return (
    <ol className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px] leading-snug text-ink3">
      {stops.slice(0, CARD_STOPS).map((stop, index) => (
        <li key={index} className="flex min-w-0 gap-1.5">
          <span className="w-3 shrink-0 tabular-nums">{index + 1}</span>
          <span className="truncate">
            {renderTemplate(stop.heading, {}, { variables: template.variables }).replace(
              /\[\[|\]\]/g,
              '',
            )}
          </span>
        </li>
      ))}
      {more > 0 ? <li className="ps-[1.125rem]">and {more} more</li> : null}
    </ol>
  );
}

function RoutePreview({
  payload,
  segments,
  onPickGap,
}: {
  readonly payload: ArticleTemplatePayload;
  readonly segments: (text: string) => TemplateSegment[];
  readonly onPickGap: (key: string) => void;
}) {
  const line = (text: string | undefined, className: string) =>
    text ? (
      <TemplateText segments={segments(text)} onPickGap={onPickGap} className={className} />
    ) : null;
  const stops = articleTemplateOutline(payload);
  return (
    <section
      aria-label="What you start with"
      className="flex min-w-0 flex-col gap-3 rounded-[var(--radius)] border border-edge bg-panel2/50 p-3"
    >
      <div className="flex min-w-0 flex-col gap-1">
        {line(payload.title, 'text-[15px] font-semibold')}
        {line(payload.question, 'text-ink2')}
        {line(payload.bigIdea, 'text-ink2')}
      </div>
      {stops.length > 0 ? (
        <ol className="m-0 flex list-none flex-col gap-2 border-t border-edge p-0 pt-3">
          {stops.map((stop, index) => (
            <li key={index} className="flex min-w-0 gap-2 text-[13px]">
              <span className="w-4 shrink-0 tabular-nums text-ink3">{index + 1}</span>
              <span className="min-w-0">
                {line(stop.heading, 'font-medium')}
                {stop.room ? (
                  <span className="block text-[12px] text-ink3">Room: {stop.room}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

interface ArticleTemplatePickerProps {
  readonly onClose: () => void;
  /** The open draft holds writing that starting from a template would replace. */
  readonly replaces: boolean;
  readonly onUse: (fields: ComposerFields, title: string) => void;
}

/** Pick a structure, name the concept and the reader, and see the route before it is written. */
export function ArticleTemplatePicker({ onClose, replaces, onUse }: ArticleTemplatePickerProps) {
  // A saved article keeps only the parts its writer picked.
  const view = useTemplateLibrary('learn', ARTICLE_TEMPLATE_SURFACE, ARTICLE_TEMPLATES, {
    partial: true,
  });
  const actions = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<ArticleTemplate | null>(null);
  const [editing, setEditing] = useState<SavedTemplate<ArticleTemplatePayload> | null>(null);
  const fillable = useMemo(() => picked && fillableArticleTemplate(picked), [picked]);

  const use = (template: ArticleTemplate, values: Readonly<Record<string, string>>) => {
    const stable = (template.variables ?? []).filter((variable) => variable.remember);
    view.library.markUsed(
      template.id,
      Object.fromEntries(stable.map((variable) => [variable.key, values[variable.key]])),
    );
    onUse(articleFieldsFromTemplate(template, values), template.title);
    onClose();
  };

  return (
    <>
      <TemplateSteps
        title="Start from a structure"
        description="Each one lays out the argument and its rooms. You bring the concept and the reader."
        gallery={
          <TemplateGallery<ArticleTemplate>
            {...actions}
            categories={ARTICLE_TEMPLATE_CATEGORIES}
            onPick={setPicked}
            onEdit={({ id }) => setEditing(view.saved.find((item) => item.id === id) ?? null)}
            searchLabel="Search article structures"
            searchPlaceholder="Search by purpose, such as compare or outage"
            renderPreview={(template) => <OutlinePreview template={template} />}
            renderMeta={(template) =>
              countOf(
                articleTemplateOutline(template.payload).filter((stop) => stop.room).length,
                'room',
              )
            }
          />
        }
        picked={picked}
        fillable={fillable}
        remembered={view.answers}
        needed={picked ? (values) => neededArticleAnswers(picked, values) : undefined}
        nothingToFill="Nothing to fill in. The draft starts with these sections and rooms."
        renderPreview={(draft, focusField) =>
          picked ? (
            <RoutePreview
              payload={picked.payload}
              segments={draft.segments}
              onPickGap={focusField}
            />
          ) : null
        }
        note={
          replaces
            ? 'This takes the place of the draft you have open. You can undo it.'
            : 'Notes in italics show what to write. Replace them as you go.'
        }
        useLabel={replaces ? 'Replace draft' : 'Start writing'}
        onUse={(draft) => {
          if (picked) use(picked, draft.values);
          return undefined;
        }}
        onBack={() => setPicked(null)}
        onClose={onClose}
      />
      {editing ? (
        <SaveArticleTemplate
          payload={editing.payload}
          suggestedTitle={editing.title}
          template={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

import { useId, useMemo, useState } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { renderTemplate, type TemplateSegment } from '@linearbits/shared/templates';
import {
  TemplateFields,
  TemplateGallery,
  TemplateText,
  templateFieldId,
  useTemplateDraft,
} from '@linearbits/shared/templates/ui';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { ARTICLE_TEMPLATE_CATEGORIES, ARTICLE_TEMPLATES } from '../articleStarterTemplates';
import type { ComposerFields } from '../composerModel';
import { countOf } from '../format';
import {
  articleFieldsFromTemplate,
  articleTemplateOutline,
  fillableArticleTemplate,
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

function FillTemplate({
  template,
  answers,
  replaces,
  titleId,
  onBack,
  onClose,
  onStart,
}: {
  readonly template: ArticleTemplate;
  readonly answers: Readonly<Record<string, string>>;
  readonly replaces: boolean;
  readonly titleId: string;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onStart: (values: Readonly<Record<string, string>>) => void;
}) {
  const fieldPrefix = useId();
  const fillable = useMemo(() => fillableArticleTemplate(template), [template]);
  const draft = useTemplateDraft(fillable, { remembered: answers });
  const [checked, setChecked] = useState(false);
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(fieldPrefix, key))?.focus();
  const start = () => {
    const first = draft.unfinished[0];
    if (first) {
      setChecked(true);
      focusField(first.key);
      return;
    }
    onStart(draft.values);
  };
  return (
    <>
      <DialogHeader
        id={titleId}
        title={template.title}
        description={template.when ?? template.description}
        onClose={onClose}
      />
      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
        {draft.variables.length > 0 ? (
          <TemplateFields
            idPrefix={fieldPrefix}
            variables={draft.variables}
            resolved={draft.resolved}
            onChange={draft.setValue}
            onReset={draft.resetValue}
            {...(checked ? { problems: draft.problems } : {})}
          />
        ) : (
          <p className="m-0 text-[13px] text-ink2">
            Nothing to fill in. The draft starts with these sections and rooms.
          </p>
        )}
        <RoutePreview payload={template.payload} segments={draft.segments} onPickGap={focusField} />
      </div>
      <DialogFooter>
        <p className="m-0 me-auto text-[12px] text-ink2" role={replaces ? 'note' : undefined}>
          {replaces
            ? 'This takes the place of the draft you have open. You can undo it.'
            : 'Notes in italics show what to write. Replace them as you go.'}
        </p>
        <Btn variant="quiet" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          Back
        </Btn>
        <Btn variant="primary" onClick={start}>
          {replaces ? 'Replace draft' : 'Start writing'}
        </Btn>
      </DialogFooter>
    </>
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
  const titleId = useId();
  const view = useTemplateLibrary('learn', ARTICLE_TEMPLATE_SURFACE, ARTICLE_TEMPLATES);
  const actions = useTemplateGalleryActions(view);
  const [picked, setPicked] = useState<ArticleTemplate | null>(null);
  const [editing, setEditing] = useState<ArticleTemplate | null>(null);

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
      <SectionedDialog open onClose={onClose} size="xlarge" labelledBy={titleId}>
        {picked ? (
          <FillTemplate
            key={picked.id}
            template={picked}
            answers={view.answers}
            replaces={replaces}
            titleId={titleId}
            onBack={() => setPicked(null)}
            onClose={onClose}
            onStart={(values) => use(picked, values)}
          />
        ) : (
          <>
            <DialogHeader
              id={titleId}
              title="Start from a structure"
              description="Each one lays out the argument and its rooms. You bring the concept and the reader."
              onClose={onClose}
            />
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <TemplateGallery<ArticleTemplate>
                {...actions}
                categories={ARTICLE_TEMPLATE_CATEGORIES}
                onPick={setPicked}
                onEdit={setEditing}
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
            </div>
          </>
        )}
      </SectionedDialog>
      {editing ? (
        <SaveArticleTemplate
          payload={editing.payload}
          suggestedTitle={editing.title}
          template={{
            id: editing.id,
            description: editing.description,
            category: editing.category,
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

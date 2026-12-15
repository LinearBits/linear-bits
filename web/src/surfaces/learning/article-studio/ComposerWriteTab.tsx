import { type Dispatch, type SetStateAction, useRef } from 'react';
import { flushSync } from 'react-dom';
import type { Block } from '@/hooks/blockEditor';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { slugifyArticleSlug } from './articleDrafts';
import type { ArticleSceneBlock } from './articleDocFormat';
import { ArticleMetadataForm } from './ArticleMetadataForm';
import { ComposerRouteRail } from './ComposerRouteRail';
import { type CalloutPreset, ComposerEditorPanel, composerPanelProps } from './ComposerParts';
import type { ComposerFields } from './composerModel';

/** Whether the memory-route panel sits beside the editor; a per-author layout choice. */
export const ROUTE_PANEL_KEY = 'article-studio:composer-route';

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

/** The Block Editor tab: the article's details, its block document, and the memory route beside it. */
export function ComposerWriteTab({
  fields,
  setFields,
  slugTouched,
  onSlugTyped,
  fallbackSlug,
  readingMinutes,
  scenes,
  blocks,
  hasSources,
  showRoute,
  onShowRouteChange,
  onOpenStack,
  onAddSection,
  onInsertCallout,
  onAddSources,
}: {
  fields: ComposerFields;
  setFields: Dispatch<SetStateAction<ComposerFields>>;
  slugTouched: boolean;
  onSlugTyped: () => void;
  fallbackSlug: string;
  readingMinutes: number;
  scenes: readonly ArticleSceneBlock[];
  blocks: Block[];
  hasSources: boolean;
  showRoute: boolean;
  onShowRouteChange: (next: boolean) => void;
  onOpenStack: () => void;
  onAddSection: () => void;
  onInsertCallout: (preset: CalloutPreset) => void;
  onAddSources: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const showRouteRef = useRef<HTMLButtonElement>(null);
  const hideRouteRef = useRef<HTMLButtonElement>(null);
  // The button that toggles the panel unmounts, so focus moves to the one that undoes it.
  const toggleRoute = (next: boolean) => {
    flushSync(() => onShowRouteChange(next));
    (next ? hideRouteRef : showRouteRef).current?.focus();
  };
  const jumpToRoom = (index: number) => {
    const rooms = editorRef.current?.querySelectorAll('[data-article-block="scene"]');
    rooms?.[index]?.scrollIntoView({
      behavior: readReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
  };
  const set =
    <K extends keyof ComposerFields>(key: K) =>
    (value: ComposerFields[K]) =>
      setFields((current) => (current[key] === value ? current : { ...current, [key]: value }));

  return (
    <div
      {...composerPanelProps('write')}
      className={`grid grid-cols-1 items-start gap-4 ${
        showRoute ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''
      }`}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <ArticleMetadataForm
          readingMinutes={readingMinutes}
          sceneCount={scenes.length}
          title={fields.title}
          onTitleChange={(title) =>
            setFields((current) => ({
              ...current,
              title,
              ...(slugTouched ? {} : { slug: slugifyArticleSlug(title, fallbackSlug) }),
            }))
          }
          slug={fields.slug}
          onSlugChange={(slug) => {
            onSlugTyped();
            set('slug')(slug);
          }}
          seriesId={fields.seriesId}
          onSeriesIdChange={set('seriesId')}
          part={fields.part}
          onPartChange={set('part')}
          category={fields.category}
          onCategoryChange={set('category')}
          date={fields.date}
          onDateChange={set('date')}
          dek={fields.dek}
          onDekChange={set('dek')}
          question={fields.question}
          onQuestionChange={set('question')}
          bigIdea={fields.bigIdea}
          onBigIdeaChange={set('bigIdea')}
          tagsInput={fields.tagsInput}
          onTagsInputChange={set('tagsInput')}
          coverRoom={fields.coverRoom}
          onCoverRoomChange={set('coverRoom')}
          coverLead={fields.coverLead}
          onCoverLeadChange={set('coverLead')}
          coverSupport={fields.coverSupport}
          onToggleCoverSupport={(member) =>
            setFields((current) => ({
              ...current,
              coverSupport: toggled(current.coverSupport, member),
            }))
          }
          coverGlimpses={fields.coverGlimpses}
          onToggleCoverGlimpse={(stop) =>
            setFields((current) => ({
              ...current,
              coverGlimpses: toggled(current.coverGlimpses, stop),
            }))
          }
          coverSrc={fields.coverSrc}
          onCoverSrcChange={set('coverSrc')}
          coverAlt={fields.coverAlt}
          onCoverAltChange={set('coverAlt')}
          coverProbe={fields.coverProbe}
          onCoverProbeChange={set('coverProbe')}
          video={fields.video}
          onVideoChange={set('video')}
        />

        <ComposerEditorPanel
          editorRef={editorRef}
          blocks={blocks}
          onBlocksChange={(next) => set('editorJson')(JSON.stringify(next))}
          routeHidden={!showRoute}
          roomCount={scenes.length}
          showRouteRef={showRouteRef}
          onShowRoute={() => toggleRoute(true)}
          onOpenStack={onOpenStack}
          onAddSection={onAddSection}
          onInsertCallout={onInsertCallout}
          canAddSources={!hasSources}
          onAddSources={onAddSources}
        />
      </div>

      {showRoute ? (
        <ComposerRouteRail
          scenes={scenes}
          readingMinutes={readingMinutes}
          coverLead={fields.coverLead}
          onAddRoom={onAddSection}
          onJumpToRoom={jumpToRoom}
          onHide={() => toggleRoute(false)}
          hideButtonRef={hideRouteRef}
        />
      ) : null}
    </div>
  );
}

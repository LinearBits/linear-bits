import { AutotagMlBadge, useTagFieldSuggestions } from '@/hooks/useAutotagSuggestions';
import { ARTICLE_CATEGORIES, ARTICLE_SERIES } from './catalog';
import type { ArticleCastMember } from './articleDrafts';
import { FIELD, FIELD_LABEL, PANEL, PANEL_HINT, PANEL_TITLE } from './composerStyles';
import { countOf } from './format';

const CAST_OPTIONS: readonly { id: ArticleCastMember; label: string }[] = [
  { id: 'tya', label: 'Tya' },
  { id: 'leo', label: 'Leo' },
  { id: 'ness', label: 'Ness' },
  { id: 'link', label: 'Link' },
  { id: 'bruno', label: 'Bruno' },
];

export interface ArticleMetadataFormProps {
  readingMinutes: number;
  sceneCount: number;
  title: string;
  onTitleChange: (nextTitle: string) => void;
  slug: string;
  onSlugChange: (nextSlug: string) => void;
  seriesId: string;
  onSeriesIdChange: (next: string) => void;
  part: number;
  onPartChange: (next: number) => void;
  category: string;
  onCategoryChange: (next: string) => void;
  date: string;
  onDateChange: (next: string) => void;
  dek: string;
  onDekChange: (next: string) => void;
  question: string;
  onQuestionChange: (next: string) => void;
  bigIdea: string;
  onBigIdeaChange: (next: string) => void;
  tagsInput: string;
  onTagsInputChange: (next: string) => void;
  coverRoom: string;
  onCoverRoomChange: (next: string) => void;
  coverLead: ArticleCastMember;
  onCoverLeadChange: (next: ArticleCastMember) => void;
  coverSupport: readonly ArticleCastMember[];
  onToggleCoverSupport: (member: ArticleCastMember) => void;
  coverGlimpses: readonly number[];
  onToggleCoverGlimpse: (stopNumber: number) => void;
  coverSrc: string;
  onCoverSrcChange: (next: string) => void;
  coverAlt: string;
  onCoverAltChange: (next: string) => void;
  coverProbe: string;
  onCoverProbeChange: (next: string) => void;
  video: string;
  onVideoChange: (next: string) => void;
}

export function ArticleMetadataForm({
  readingMinutes,
  sceneCount,
  title,
  onTitleChange,
  slug,
  onSlugChange,
  seriesId,
  onSeriesIdChange,
  part,
  onPartChange,
  category,
  onCategoryChange,
  date,
  onDateChange,
  dek,
  onDekChange,
  question,
  onQuestionChange,
  bigIdea,
  onBigIdeaChange,
  tagsInput,
  onTagsInputChange,
  coverRoom,
  onCoverRoomChange,
  coverLead,
  onCoverLeadChange,
  coverSupport,
  onToggleCoverSupport,
  coverGlimpses,
  onToggleCoverGlimpse,
  coverSrc,
  onCoverSrcChange,
  coverAlt,
  onCoverAltChange,
  coverProbe,
  onCoverProbeChange,
  video,
  onVideoChange,
}: ArticleMetadataFormProps) {
  // A model's read of the draft's prose; offered as chips, never written in.
  const tagSuggestions = useTagFieldSuggestions(title, [dek, question, bigIdea], tagsInput);

  return (
    <section aria-label="Article metadata" className={`${PANEL} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={PANEL_TITLE}>1. Article Identity &amp; Argument Arc</h2>
        <span className={`${PANEL_HINT} tabular-nums`}>
          {readingMinutes} min read · {countOf(sceneCount, 'memory room')}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Title</span>
          <input
            aria-label="Article title"
            autoComplete="off"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Why You Remember the Road..."
            className={FIELD}
          />
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Slug</span>
          <input
            aria-label="Article slug"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={slug}
            onChange={(e) => onSlugChange(e.target.value)}
            placeholder="why-you-remember-the-road"
            className={`${FIELD} font-mono`}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Series</span>
          <select
            aria-label="Article series"
            value={seriesId}
            onChange={(e) => onSeriesIdChange(e.target.value)}
            className={FIELD}
          >
            {ARTICLE_SERIES.map((series) => (
              <option key={series.id} value={series.id}>
                {series.title}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Part #</span>
          <input
            aria-label="Series part number"
            type="number"
            inputMode="numeric"
            min={1}
            value={part}
            onChange={(e) => onPartChange(Math.max(1, Number(e.target.value) || 1))}
            className={FIELD}
          />
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Topic Category</span>
          <input
            aria-label="Topic category"
            list="article-studio-categories"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            placeholder="Memory science"
            className={FIELD}
          />
          <datalist id="article-studio-categories">
            {ARTICLE_CATEGORIES.map((facet) => (
              <option key={facet.id} value={facet.id} />
            ))}
          </datalist>
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Publish Date</span>
          <input
            aria-label="Publish date"
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className={FIELD}
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className={FIELD_LABEL}>Dek (Subtitle)</span>
        <textarea
          aria-label="Article dek"
          rows={2}
          value={dek}
          onChange={(e) => onDekChange(e.target.value)}
          placeholder="One or two sentences that say what the reader will be able to do after this."
          className={FIELD}
        />
      </label>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Core Question</span>
          <textarea
            aria-label="Core question"
            rows={2}
            value={question}
            onChange={(e) => onQuestionChange(e.target.value)}
            placeholder="Why does a familiar route come back to you when a list does not?"
            className={FIELD}
          />
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Big Idea (Answer)</span>
          <textarea
            aria-label="Big idea"
            rows={2}
            value={bigIdea}
            onChange={(e) => onBigIdeaChange(e.target.value)}
            placeholder="A place you know gives a new fact somewhere to return to."
            className={FIELD}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span className={FIELD_LABEL}>Tags (comma-separated)</span>
            <input
              aria-label="Article tags"
              value={tagsInput}
              onChange={(e) => onTagsInputChange(e.target.value)}
              placeholder="retrieval, memory-palace"
              className={FIELD}
            />
          </label>
          {tagSuggestions.tags.length > 0 ? (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Suggested topic tags"
            >
              <span className="text-[11px] font-medium text-ink3">Suggested</span>
              <AutotagMlBadge title="Tags suggested by a LinearBits machine-learning model" />
              {tagSuggestions.tags.map((tag) => (
                <button
                  tabIndex={0}
                  key={tag}
                  type="button"
                  aria-label={`Add suggested tag ${tag}`}
                  onClick={() => onTagsInputChange(tagSuggestions.append(tag))}
                  className="min-h-7 rounded-md border border-dashed border-edge px-2 py-0.5 text-[11px] text-ink2 transition-colors hover:border-good hover:text-good motion-reduce:transition-none"
                >
                  + {tag}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Cover Room Name</span>
          <input
            aria-label="Cover room name"
            value={coverRoom}
            onChange={(e) => onCoverRoomChange(e.target.value)}
            placeholder="Turnstile hall"
            className={FIELD}
          />
        </label>

        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Cover Lead Cast</span>
          <select
            aria-label="Cover lead cast"
            value={coverLead}
            onChange={(e) => onCoverLeadChange(e.target.value as ArticleCastMember)}
            className={FIELD}
          >
            {CAST_OPTIONS.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <span className={`${FIELD_LABEL} block`}>Cover Support Cast (1–2 actors)</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cover support cast">
            {CAST_OPTIONS.filter((member) => member.id !== coverLead).map((member) => {
              const selected = coverSupport.includes(member.id);
              return (
                <button
                  tabIndex={0}
                  key={member.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleCoverSupport(member.id)}
                  className={`min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none ${
                    selected
                      ? 'border-good/60 bg-goodbg text-good'
                      : 'border-edge bg-bg text-ink3 hover:text-ink'
                  }`}
                >
                  {member.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <span className={`${FIELD_LABEL} block`}>Cover Glimpsed Stops (1–2 room numbers)</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cover glimpsed stops">
            {Array.from({ length: Math.max(1, sceneCount) }, (_, idx) => idx + 1).map(
              (stopNumber) => {
                const selected = coverGlimpses.includes(stopNumber);
                return (
                  <button
                    tabIndex={0}
                    key={stopNumber}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onToggleCoverGlimpse(stopNumber)}
                    className={`min-h-8 rounded-md border px-2.5 py-1 font-mono text-xs transition-colors motion-reduce:transition-none ${
                      selected
                        ? 'border-warn/60 bg-warnbg text-warn'
                        : 'border-edge bg-bg text-ink3 hover:text-ink'
                    }`}
                  >
                    Stop {String(stopNumber).padStart(2, '0')}
                  </button>
                );
              },
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Cover Image URL</span>
          <input
            aria-label="Cover image URL"
            value={coverSrc}
            onChange={(e) => onCoverSrcChange(e.target.value)}
            placeholder="/articles/covers/why-you-remember-the-road.webp"
            className={`${FIELD} font-mono`}
          />
        </label>
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Cover Image Alt Text</span>
          <input
            aria-label="Cover image alt"
            value={coverAlt}
            onChange={(e) => onCoverAltChange(e.target.value)}
            placeholder="Turnstile hall: Tya hangs a loose page on a fixed hook while Leo watches the door."
            className={FIELD}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>Cover Probe</span>
          <input
            aria-label="Cover probe"
            value={coverProbe}
            onChange={(e) => onCoverProbeChange(e.target.value)}
            placeholder="What gives the loose page a place to return to?"
            className={FIELD}
          />
        </label>
        <label className="block space-y-1">
          <span className={FIELD_LABEL}>YouTube Video ID (optional)</span>
          <input
            aria-label="YouTube video ID"
            value={video}
            onChange={(e) => onVideoChange(e.target.value)}
            placeholder="dQw4w9WgXcQ"
            className={`${FIELD} font-mono`}
          />
        </label>
      </div>
    </section>
  );
}

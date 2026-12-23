import { useMemo, useRef, useState, type MouseEvent } from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCatalogItem } from '@/content/catalogStore';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { useAutotagSuggestions } from '@/hooks/useAutotagSuggestions';
import { autotagDocument } from '@/lib/content/autotag';
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_ITEM,
  addItemTag,
  collectTagCatalog,
  itemTagsOf,
  normalizeProblemTag,
  removeItemTag,
  useProblemTags,
} from '@/store/persistence/problemTags';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import './problem-marks.css';
import { isImeComposing } from '@/lib/utils/keyboard';
import { requestScratchView } from '@/store/persistence/scratchViews';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

/** Model topic tags offered per problem; the editor's own row holds six. */
const TOPIC_SUGGESTION_LIMIT = 3;

/**
 * Token-input tag editor: current tags render as removable chips inside the
 * field, Enter/comma commits, Backspace on an empty draft pops the last tag,
 * and the learner's existing tags surface as one-tap suggestions. Above them,
 * up to three topic tags the autotag model reads from the problem's own prose
 * (signed-in only; nothing shows when the model is off) — offered, never added.
 */
export function ProblemTagsEditor({ itemId }: { itemId: string }) {
  const runtime = useAppRuntime();
  const data = useProblemTags();
  const tags = itemTagsOf(data, itemId);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const full = tags.length >= MAX_TAGS_PER_ITEM;
  // Marks collect in My Scratch; the mark moment is where learners look for
  // them next. Optional nav: this editor mounts in provider-less hosts and
  // tests, and on the scratch page itself, where a self-link would be noise.
  const nav = useOptionalWorkspaceNavigation();
  const scratchEnabled = useFeatureFlag('scratch');
  const scratchLink = scratchEnabled && nav && nav.route !== 'scratch' ? nav : null;

  const item = useCatalogItem(itemId);
  const topicDoc = useMemo(
    () => (item ? autotagDocument(item.title, [item.summary, item.gist]) : null),
    [item],
  );
  const topicSuggestions = useAutotagSuggestions(topicDoc, {
    exclude: tags,
    limit: TOPIC_SUGGESTION_LIMIT,
    normalize: normalizeProblemTag,
  });

  const suggestions = useMemo(() => {
    const shown = new Set([...tags, ...topicSuggestions]);
    return collectTagCatalog(data)
      .filter(({ tag }) => !shown.has(tag))
      .slice(0, 6);
  }, [data, tags, topicSuggestions]);

  /**
   * Adds every comma-separated tag in `raw` (a pasted "graph, dp" is two tags).
   * The draft is cleared only once something was added, so text that is not a
   * valid tag stays in the field instead of vanishing.
   */
  const commit = (raw: string): boolean => {
    const parsed = raw.split(',').map(normalizeProblemTag);
    const valid = parsed.filter((tag): tag is string => tag !== null);
    if (valid.length === 0) return false;
    for (const tag of valid) addItemTag(itemId, tag);
    setDraft('');
    return true;
  };

  /**
   * A focused chip × or suggestion leaves with its tag, which would drop the
   * focus to <body>. Hand it on first: to the next chip's × (or the input) for
   * a removal, to a neighbouring suggestion (or the input) for an add.
   */
  const removeTag = (event: MouseEvent<HTMLButtonElement>, tag: string) => {
    event.stopPropagation();
    const button = event.currentTarget;
    if (document.activeElement === button) {
      const nextChip = button.parentElement?.nextElementSibling;
      (nextChip?.querySelector<HTMLElement>('.pmk-chip__x') ?? inputRef.current)?.focus();
    }
    removeItemTag(itemId, tag);
  };
  const addSuggestion = (event: MouseEvent<HTMLButtonElement>, tag: string) => {
    const button = event.currentTarget;
    if (document.activeElement === button) {
      const neighbour = [button.nextElementSibling, button.previousElementSibling].find(
        (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
      );
      // The last free slot hides every suggestion.
      const roomLeft = tags.length + 1 < MAX_TAGS_PER_ITEM;
      ((roomLeft && neighbour) || inputRef.current)?.focus();
    }
    addItemTag(itemId, tag);
  };

  return (
    <div className="pmk-editor">
      <div className="pmk-editor__head">
        <span>Tags</span>
        <span className="pmk-editor__count">
          {tags.length}/{MAX_TAGS_PER_ITEM}
        </span>
      </div>
      {/* Clicking anywhere in the field focuses the input — the chips read as
          its content; keyboard users reach the input directly. */}
      <div className="pmk-editor__field" onClick={() => inputRef.current?.focus()}>
        {tags.map((tag) => (
          <span key={tag} className="pmk-chip">
            <span className="pmk-chip__text">{tag}</span>
            <button
              tabIndex={0}
              type="button"
              className="pmk-chip__x"
              aria-label={`Remove tag ${tag}`}
              onClick={(event) => removeTag(event, tag)}
            >
              <XIcon aria-hidden />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          className="pmk-editor__input"
          value={draft}
          placeholder={full ? 'Tag limit reached' : tags.length ? 'Add…' : 'Add a tag…'}
          // Read-only, not disabled, at the cap: the twelfth Enter would
          // otherwise drop the focus to <body>, and Backspace still pops a tag.
          readOnly={full}
          aria-disabled={full || undefined}
          aria-label="Add a tag"
          spellCheck={false}
          onChange={(event) => {
            const value = event.target.value;
            const lastComma = value.lastIndexOf(',');
            if (lastComma === -1) {
              setDraft(value.slice(0, MAX_TAG_LENGTH));
              return;
            }
            // Everything up to the last comma is finished tags; the rest is
            // still being typed.
            if (commit(value.slice(0, lastComma))) {
              setDraft(
                value
                  .slice(lastComma + 1)
                  .trimStart()
                  .slice(0, MAX_TAG_LENGTH),
              );
            } else {
              setDraft(value.slice(0, MAX_TAG_LENGTH));
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeComposing(event)) {
              event.preventDefault();
              commit(draft);
            } else if (event.key === 'Backspace' && draft === '' && tags.length > 0) {
              removeItemTag(itemId, tags[tags.length - 1]!);
            }
          }}
          onBlur={() => {
            if (draft.trim()) commit(draft);
          }}
        />
      </div>
      {topicSuggestions.length > 0 && !full ? (
        <div
          className="pmk-editor__suggest pmk-editor__suggest--topics"
          role="group"
          aria-label="Suggested topic tags"
        >
          <span className="pmk-editor__suggest-label">
            <MlBadge title="Tags suggested by a LinearBits machine-learning model" />
            Suggested
          </span>
          {topicSuggestions.map((tag) => (
            <button
              tabIndex={0}
              key={tag}
              type="button"
              className="pmk-editor__suggest-btn"
              aria-label={`Add suggested tag ${tag}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => addSuggestion(event, tag)}
            >
              <PlusIcon aria-hidden />
              {tag}
            </button>
          ))}
        </div>
      ) : null}
      {suggestions.length > 0 && !full ? (
        <div className="pmk-editor__suggest" role="group" aria-label="Your existing tags">
          {suggestions.map(({ tag }) => (
            <button
              tabIndex={0}
              key={tag}
              type="button"
              className="pmk-editor__suggest-btn"
              aria-label={`Add tag ${tag}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => addSuggestion(event, tag)}
            >
              <PlusIcon aria-hidden />
              {tag}
            </button>
          ))}
        </div>
      ) : null}
      <p className="pmk-editor__hint">
        Enter adds a tag · filter by tag on boards and in search
        {scratchLink ? (
          <>
            {' · '}
            {/* No hover warm here: this editor renders inside the pad's own
                chunk graph, so importing the warmer would close an import
                cycle. Navigation lazy-loads the pad normally. */}
            <button
              tabIndex={0}
              type="button"
              className="pmk-editor__hint-link"
              onClick={() => {
                requestScratchView('tags', runtime);
                scratchLink.enterScratch();
              }}
            >
              collected in My Scratch
            </button>
          </>
        ) : null}
      </p>
    </div>
  );
}

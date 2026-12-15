import { ActionBar, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { SummaryBlockEditor } from './SummaryBlockEditor';
import { TITLE_REQUIRED, type ContentAdminModel } from './useContentAdminModel';

export function TopicEditorPanel({ model }: { model: ContentAdminModel }) {
  const {
    selection,
    topicDraft,
    setTopicDraft,
    topicDirty,
    saving,
    canEditContent,
    canDeleteContent,
    saveTopic,
    toggleArchive,
    hardDelete,
  } = model;
  if (selection?.kind !== 'topic') return null;
  const titleMissing = !topicDraft.title.trim();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <h2 className="truncate text-sm font-semibold">Topic · {selection.topic.id}</h2>
      <fieldset disabled={!canEditContent} className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Title"
          className="sm:col-span-2"
          {...(titleMissing
            ? { error: `${TITLE_REQUIRED} Save stays disabled until it is filled in.` }
            : {})}
        >
          <input
            className={inputCls}
            value={topicDraft.title}
            onChange={(e) => setTopicDraft((d) => ({ ...d, title: e.target.value }))}
          />
        </Field>
        <Field label="Sort order">
          <input
            type="number"
            className={inputCls}
            value={topicDraft.sortOrder}
            onChange={(e) =>
              setTopicDraft((d) => ({ ...d, sortOrder: Number(e.target.value) || 0 }))
            }
          />
        </Field>
        <Field label="Summary" className="sm:col-span-2">
          <SummaryBlockEditor
            value={topicDraft.summary}
            disabled={!canEditContent}
            onChange={(summary) => setTopicDraft((d) => ({ ...d, summary }))}
          />
        </Field>
      </fieldset>
      <ActionBar
        saving={saving}
        archived={!!selection.topic.archived}
        dirty={topicDirty && !titleMissing}
        {...(canEditContent
          ? { onSave: () => void saveTopic(), onArchive: () => void toggleArchive() }
          : {})}
        {...(canDeleteContent ? { onDelete: () => void hardDelete() } : {})}
      />
    </div>
  );
}

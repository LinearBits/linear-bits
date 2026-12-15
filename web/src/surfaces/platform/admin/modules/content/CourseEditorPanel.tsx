import { ActionBar, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { SummaryBlockEditor } from './SummaryBlockEditor';
import { TITLE_REQUIRED, type ContentAdminModel } from './useContentAdminModel';

export function CourseEditorPanel({ model }: { model: ContentAdminModel }) {
  const {
    selection,
    courseDraft,
    setCourseDraft,
    courseDirty,
    saving,
    canEditContent,
    canDeleteContent,
    saveCourse,
    toggleArchive,
    hardDelete,
  } = model;
  if (selection?.kind !== 'course') return null;
  const titleMissing = !courseDraft.title.trim();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <h2 className="truncate text-sm font-semibold">Course · {selection.course.id}</h2>
      <fieldset disabled={!canEditContent} className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Title"
          {...(titleMissing
            ? { error: `${TITLE_REQUIRED} Save stays disabled until it is filled in.` }
            : {})}
        >
          <input
            className={inputCls}
            value={courseDraft.title}
            onChange={(e) => setCourseDraft((d) => ({ ...d, title: e.target.value }))}
          />
        </Field>
        <Field label="Icon (Lucide)">
          <input
            className={inputCls}
            value={courseDraft.icon}
            onChange={(e) => setCourseDraft((d) => ({ ...d, icon: e.target.value }))}
          />
        </Field>
        <Field label="Group">
          <input
            className={inputCls}
            value={courseDraft.group}
            onChange={(e) => setCourseDraft((d) => ({ ...d, group: e.target.value }))}
          />
        </Field>
        <Field label="Family">
          <input
            className={inputCls}
            value={courseDraft.family}
            onChange={(e) => setCourseDraft((d) => ({ ...d, family: e.target.value }))}
          />
        </Field>
        <Field label="Sort order">
          <input
            type="number"
            className={inputCls}
            value={courseDraft.sortOrder}
            onChange={(e) =>
              setCourseDraft((d) => ({ ...d, sortOrder: Number(e.target.value) || 0 }))
            }
          />
        </Field>
        <Field label="Summary" className="sm:col-span-2">
          <SummaryBlockEditor
            value={courseDraft.summary}
            disabled={!canEditContent}
            onChange={(summary) => setCourseDraft((d) => ({ ...d, summary }))}
          />
        </Field>
      </fieldset>
      <ActionBar
        saving={saving}
        archived={!!selection.course.archived}
        dirty={courseDirty && !titleMissing}
        {...(canEditContent
          ? { onSave: () => void saveCourse(), onArchive: () => void toggleArchive() }
          : {})}
        {...(canDeleteContent ? { onDelete: () => void hardDelete() } : {})}
      />
    </div>
  );
}

import { useCallback, useEffect, useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ConfirmDialog } from '@admin/shell/overlays';
import { ContentCatalogTree } from './ContentCatalogTree';
import { useContentAdminModel } from './useContentAdminModel';
import { ContentCatalogHeader } from './ContentCatalogHeader';
import { ContentInlineCreateBar } from './ContentInlineCreateBar';
import { ContentEditorEmptyState } from './ContentEditorEmptyState';
import { CourseEditorPanel } from './CourseEditorPanel';
import { TopicEditorPanel } from './TopicEditorPanel';
import { ItemEditorPanel } from './ItemEditorPanel';
import { clearCatalogCourseFocus, useCatalogCourseFocus } from './catalogFocus';

export function ContentModule() {
  const runtime = useAppRuntime();
  const model = useContentAdminModel();
  const {
    saveScope,
    error,
    catalogError,
    selection,
    query,
    setQuery,
    expanded,
    setExpanded,
    visibleCourses,
    courses,
    loading,
    saving,
    canCreateContent,
    canEditContent,
    canDeleteContent,
    requestSelectCourse,
    requestSelectTopic,
    requestSelectItem,
    addTopic,
    addItem,
    moveItem,
    createDraft,
    pendingDelete,
    setPendingDelete,
    confirmPendingDelete,
    discardDialog,
    actionDialog,
    conflictDialog,
    problemDetail,
  } = model;
  const pendingDeleteLabel = useMemo(() => {
    if (!pendingDelete) return '';
    const { kind, id } = pendingDelete;
    let title: string | undefined;
    if (kind === 'problem') title = problemDetail?.id === id ? problemDetail.title : undefined;
    for (const course of courses) {
      if (title) break;
      if (kind === 'course' && course.id === id) title = course.title;
      // Unplaced items sit beside the topics, not in them.
      if (kind === 'item') title = course.unplacedItems?.find((item) => item.id === id)?.title;
      for (const topic of course.topics ?? []) {
        if (title) break;
        if (kind === 'topic' && topic.id === id) title = topic.title;
        if (kind === 'item') title = topic.items?.find((item) => item.id === id)?.title;
      }
    }
    return title ? `“${title}” (${id})` : id;
  }, [courses, pendingDelete, problemDetail]);
  // "Edit in Catalog" from the Courses tab: select and expand that course once the tree has it.
  const focusCourseId = useCatalogCourseFocus();
  useEffect(() => {
    if (!focusCourseId || loading) return;
    const target = courses.find((course) => course.id === focusCourseId);
    if (!target) return;
    clearCatalogCourseFocus(runtime);
    setExpanded((current) => ({ ...current, [target.id]: true }));
    requestSelectCourse(target);
  }, [runtime, focusCourseId, loading, courses, requestSelectCourse, setExpanded]);
  const clearQuery = useCallback(() => setQuery(''), [setQuery]);
  const toggleExpanded = useCallback(
    (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] })),
    [setExpanded],
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg text-ink" ref={saveScope}>
      <ContentCatalogHeader model={model} />

      {error ? (
        <div
          role="alert"
          className="border-b border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-1.5 text-xs text-bad"
        >
          {error}
        </div>
      ) : null}

      {canCreateContent && createDraft ? <ContentInlineCreateBar model={model} /> : null}

      {/* A fixed tree rail beside an editor that takes the rest: the tree only
          needs room for titles, the editors need every column they can get. */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(16rem,45%)_minmax(0,1fr)] overflow-hidden md:grid-cols-[minmax(15rem,19rem)_minmax(0,1fr)] md:grid-rows-1">
        <ContentCatalogTree
          courses={visibleCourses}
          query={query}
          onClearQuery={clearQuery}
          loading={loading}
          error={catalogError}
          saving={saving}
          canCreate={canCreateContent}
          canEdit={canEditContent}
          selection={selection}
          expanded={expanded}
          onToggleExpanded={toggleExpanded}
          onSelectCourse={requestSelectCourse}
          onSelectTopic={requestSelectTopic}
          onSelectItem={requestSelectItem}
          onAddTopic={addTopic}
          onAddItem={addItem}
          onMoveItem={moveItem}
        />

        <section aria-label="Content editor" className="min-h-0 min-w-0 overflow-y-auto p-3 md:p-4">
          {/* Hidden, not unmounted, while a record is open: a half-filled guided
              create or a previewed import file is still there on the way back. */}
          <div hidden={Boolean(selection)}>
            <ContentEditorEmptyState
              canEdit={canEditContent}
              canCreate={canCreateContent}
              courses={courses}
              loading={loading}
            />
          </div>
          {selection?.kind === 'course' ? <CourseEditorPanel model={model} /> : null}
          {selection?.kind === 'topic' ? <TopicEditorPanel model={model} /> : null}
          {selection?.kind === 'item' ? <ItemEditorPanel model={model} /> : null}
        </section>
      </div>

      {discardDialog}
      {actionDialog}
      {conflictDialog}

      {canDeleteContent && pendingDelete ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDelete(null)}
          title={`Permanently delete this ${pendingDelete.kind}?`}
          description={`This removes ${pendingDeleteLabel} and everything the database cascades from it. This cannot be undone.`}
          confirmLabel={`Delete ${pendingDelete.kind}`}
          confirmText={pendingDelete.id}
          destructive
          onConfirm={confirmPendingDelete}
        />
      ) : null}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileTextIcon, Loader2Icon, PlusIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { getAdminSiteConfig, listAdminPages } from '@linearbits/shared/api/adminUsersApi';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { consoleChrome } from '@admin/shell/console';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import {
  btnCls,
  slugify,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { cn } from '@linearbits/shared/ui/cn';
import {
  addChildBlock,
  findBlockInRoot,
  flattenBlockTree,
  insertAfterBlock,
  removeBlockFromRoot,
} from './blockEditorForms';
import {
  newBlockNode,
  PAGE_CSV_COLUMNS,
  pageSnapshot,
  parentBlockId,
  validPageSlug,
  type PageOperation,
} from './pagesHelpers';
import { createPageActions } from './pageMutationHelpers';
import { usePageDetailSidebar } from './usePageDetailSidebar';
import { PageLibrarySidebar } from './PageLibrarySidebar';
import type { PageTemplateChoice } from './pageTemplates';
import { PageEditorHeader } from './PageEditorHeader';
import { PageEditorPane } from './PageEditorPane';
import { PageBlockOutlinePane } from './PageBlockOutlinePane';
import {
  PageConfirmDialogs,
  type PendingBlockRemoval,
  type PendingDiscard,
} from './PageConfirmDialogs';

export function PagesModule() {
  const canCreatePage = useAdminPermission('pages', 'create');
  const canEditPage = useAdminPermission('pages', 'edit');
  const canDeletePage = useAdminPermission('pages', 'delete');
  const { toast } = useToast();
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PageRecord | null>(null);
  const [lastSaved, setLastSaved] = useState('');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [revisionConflict, setRevisionConflict] = useState('');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [liveSlug, setLiveSlug] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'live' | 'draft'>('all');
  const [query, setQuery] = useState('');
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);
  const [pendingBlockRemoval, setPendingBlockRemoval] = useState<PendingBlockRemoval | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newTemplate, setNewTemplate] = useState<PageTemplateChoice | null>(null);
  const [createError, setCreateError] = useState('');
  // The create form opens on demand (New) so the library is a list, not a form.
  const [createOpen, setCreateOpen] = useState(false);
  const [createFocusRequest, setCreateFocusRequest] = useState(0);
  const [blockDataValid, setBlockDataValid] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [pageComposeMode, setPageComposeMode] = useState<'preview' | 'blockEditor'>('preview');
  const createTitleRef = useRef<HTMLInputElement>(null);
  const editorPaneRef = useRef<HTMLElement>(null);
  const outlinePaneRef = useRef<HTMLElement>(null);
  const operationInFlightRef = useRef<PageOperation | null>(null);

  const beginOperation = useCallback((operation: PageOperation) => {
    if (operationInFlightRef.current) return false;
    operationInFlightRef.current = operation;
    return true;
  }, []);

  const endOperation = useCallback((operation: PageOperation) => {
    if (operationInFlightRef.current === operation) operationInFlightRef.current = null;
  }, []);

  const isDirty = useMemo(
    () => Boolean(draft && pageSnapshot(draft) !== lastSaved),
    [draft, lastSaved],
  );
  const trimmedQuery = query.trim().toLowerCase();
  const filteredPages = useMemo(
    () =>
      pages.filter((p) => {
        if (listFilter === 'live' && !p.published) return false;
        if (listFilter === 'draft' && p.published) return false;
        if (!trimmedQuery) return true;
        return (
          p.title.toLowerCase().includes(trimmedQuery) ||
          p.slug.toLowerCase().includes(trimmedQuery)
        );
      }),
    [pages, listFilter, trimmedQuery],
  );
  const hasPendingChanges = isDirty || !blockDataValid;
  const liveCount = useMemo(() => pages.filter((page) => page.published).length, [pages]);

  /** The library as filtered on screen; the audit row is written before the file. */
  const exportPages = async () => {
    setExporting(true);
    try {
      await recordConsoleExport('pages', filteredPages.length, {
        filter: listFilter === 'all' ? '' : listFilter,
        q: trimmedQuery,
      });
      downloadCsv('pages', PAGE_CSV_COLUMNS, filteredPages);
      toast(
        `Exported ${filteredPages.length} page${filteredPages.length === 1 ? '' : 's'}`,
        'good',
      );
    } catch (err) {
      toast(
        `Export not recorded, so no file was made: ${err instanceof Error ? err.message : String(err)}`,
        'bad',
      );
    } finally {
      setExporting(false);
    }
  };

  const metadataValid = Boolean(draft?.title.trim() && draft?.slug && validPageSlug(draft.slug));
  const mutationBusy = saving || publishing || unpublishing || deleting;
  const interactionBusy = loading || openingId !== null || creating || mutationBusy;
  const editorReadOnly = interactionBusy || !canEditPage || Boolean(draft?.published);
  const derivedSlug = slugify(newTitle);
  const slugOverride = newSlug.trim();
  const createSlug = slugOverride || derivedSlug;
  const createSlugValid = !slugOverride || validPageSlug(slugOverride);
  // An empty library has nothing else to offer, so the form starts open there.
  const showCreate =
    canCreatePage && (createOpen || (!loading && !listError && pages.length === 0));

  const openCreate = () => {
    // Pressed again while open, New only refocuses: a half-typed title stays.
    if (!showCreate) {
      setNewTitle('');
      setNewSlug('');
      setNewTemplate(null);
      setCreateError('');
      setCreateOpen(true);
    }
    setCreateFocusRequest((n) => n + 1);
  };
  const closeCreate = () => {
    setCreateOpen(false);
    setNewTitle('');
    setNewSlug('');
    setNewTemplate(null);
    setCreateError('');
  };

  // Site config is full-admin only: an editor's 403 resolves to null and just
  // leaves the landing-hero badge off instead of failing the whole module.
  const heroConfigQuery = useAccountQuery(
    accountQuery(
      ['admin', 'pages', 'hero-config'],
      async () => {
        try {
          const config = await getAdminSiteConfig();
          return config?.homeHeroPageSlug?.trim() ?? '';
        } catch {
          return '';
        }
      },
      { staleTime: 0 },
    ),
  );
  const heroSlug = heroConfigQuery.data ?? '';

  // The landing hero resolves whatever slug the server currently stores, so a
  // slug the operator is halfway through renaming still counts as the hero page.
  const savedSlug = draft ? (pages.find((page) => page.id === draft.id)?.slug ?? draft.slug) : '';
  const isHeroPage = Boolean(heroSlug) && heroSlug === savedSlug;

  const syncPageInList = useCallback((page: PageRecord) => {
    setPages((current) => {
      const index = current.findIndex((candidate) => candidate.id === page.id);
      if (index < 0) return [page, ...current];
      const next = [...current];
      next[index] = page;
      return next;
    });
  }, []);

  useUnsavedChangesWarning(hasPendingChanges);

  useEffect(() => {
    if (createFocusRequest > 0) createTitleRef.current?.focus();
  }, [createFocusRequest]);

  const refresh = useCallback(async () => {
    if (!beginOperation('refresh')) return;
    setLoading(true);
    setListError('');
    try {
      setPages(await listAdminPages());
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Failed to load pages');
    } finally {
      endOperation('refresh');
      setLoading(false);
    }
  }, [beginOperation, endOperation]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const { saveDraft, open, create, duplicate, transitionPublishState, deleteDraft } =
    createPageActions({
      pages,
      draft,
      selectedId,
      newTitle,
      newTemplateId: newTemplate?.id ?? null,
      createSlug,
      createSlugValid,
      canCreatePage,
      canEditPage,
      canDeletePage,
      interactionBusy,
      isDirty,
      hasPendingChanges,
      blockDataValid,
      metadataValid,
      createTitleRef,
      operationInFlightRef,
      beginOperation,
      endOperation,
      syncPageInList,
      setPages,
      setSelectedId,
      setDraft,
      setLastSaved,
      setSelectedBlockId,
      setLiveSlug,
      setBlockDataValid,
      setRevisionConflict,
      setSaving,
      setPublishing,
      setUnpublishing,
      setDeleting,
      setOpeningId,
      setCreating,
      setNewTitle,
      setNewSlug,
      clearNewTemplate: () => setNewTemplate(null),
      setCreateError,
      setCreateOpen,
      setListFilter,
      setPendingDiscard,
      setConfirmPublish,
      setConfirmUnpublish,
      setConfirmDelete,
      toast,
    });

  useAdminSaveShortcut(
    () => void saveDraft(),
    Boolean(draft) && isDirty && !editorReadOnly && blockDataValid && metadataValid,
  );

  const selectedBlock =
    draft && selectedBlockId ? findBlockInRoot(draft.content.root, selectedBlockId) : null;
  const selectedBlockParentId =
    draft && selectedBlock ? parentBlockId(draft.content.root, selectedBlock.id) : null;
  // Walked once per tree edit, not per render: pages hold up to 5000 blocks, and a
  // keystroke in the title or the library search re-renders this module.
  const blockRoot = draft?.content.root;
  const flatBlocks = useMemo(() => (blockRoot ? flattenBlockTree(blockRoot) : []), [blockRoot]);

  const updateRoot = (root: BlockNode[]) => {
    if (!draft || editorReadOnly) return;
    setDraft({ ...draft, content: { ...draft.content, root } });
  };

  const removeBlock = (id: string) => {
    if (!draft) return;
    const nextRoot = removeBlockFromRoot(draft.content.root, id);
    updateRoot(nextRoot);
    if (selectedBlockId && !findBlockInRoot(nextRoot, selectedBlockId)) {
      setSelectedBlockId(null);
      setBlockDataValid(true);
    }
  };

  const addBlock = (pluginId: string) => {
    if (!draft || editorReadOnly) return;
    if (!blockDataValid) {
      toast('Fix invalid block JSON before changing blocks.', 'bad');
      return;
    }
    const node = newBlockNode(pluginId);
    if (selectedBlock?.pluginId === 'container') {
      updateRoot(addChildBlock(draft.content.root, selectedBlock.id, node));
    } else if (selectedBlock) {
      updateRoot(insertAfterBlock(draft.content.root, selectedBlock.id, node));
    } else {
      updateRoot([...draft.content.root, node]);
    }
    setSelectedBlockId(node.id);
  };

  const { hasDetailHost, detailOpen, openPageDetails } = usePageDetailSidebar({
    draft,
    pages,
    isHeroPage,
    isDirty,
    blockCount: flatBlocks.length,
  });

  if (loading && !draft) {
    return (
      <div className="grid h-full place-items-center" role="status" aria-live="polite">
        <Loader2Icon className="h-6 w-6 animate-spin text-ink3" aria-hidden="true" />
        <span className="sr-only">Loading pages</span>
      </div>
    );
  }

  const iconBtnCls = cn(btnCls, 'min-h-11 min-w-11 justify-center px-2 sm:min-h-8 sm:min-w-8');

  return (
    <div
      className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-[16rem_minmax(0,1fr)] md:overflow-hidden"
      aria-busy={interactionBusy}
    >
      <PageLibrarySidebar
        pages={pages}
        filteredPages={filteredPages}
        liveCount={liveCount}
        selectedId={selectedId}
        openingId={openingId}
        loading={loading}
        exporting={exporting}
        creating={creating}
        interactionBusy={interactionBusy}
        canCreatePage={canCreatePage}
        showCreate={showCreate}
        createOpen={createOpen}
        createTitleRef={createTitleRef}
        newTitle={newTitle}
        newSlug={newSlug}
        newTemplate={newTemplate}
        onNewTemplateChange={setNewTemplate}
        derivedSlug={derivedSlug}
        createSlug={createSlug}
        createSlugValid={createSlugValid}
        createError={createError}
        query={query}
        listFilter={listFilter}
        listError={listError}
        iconBtnCls={iconBtnCls}
        onRefresh={() => void refresh()}
        onExport={() => void exportPages()}
        onOpenCreate={openCreate}
        onCloseCreate={closeCreate}
        onNewTitleChange={(value) => {
          setNewTitle(value);
          setCreateError('');
        }}
        onNewSlugChange={(value) => {
          setNewSlug(value);
          setCreateError('');
        }}
        onCreate={() => void create()}
        onQueryChange={setQuery}
        onListFilterChange={setListFilter}
        onOpenPage={(id) => void open(id)}
      />

      {!draft ? (
        <section className="grid min-h-80 place-items-center p-3 md:min-h-0">
          <div className={cn(consoleChrome.empty, 'max-w-sm')}>
            <FileTextIcon
              className="h-6 w-6 text-[color:color-mix(in_srgb,var(--text-3)_60%,transparent)]"
              aria-hidden="true"
            />
            <p className="font-semibold text-ink">Select or create a page</p>
            <p className="text-[11px] text-ink3">
              Open a page from the library to edit its blocks, or start a new draft.
            </p>
            {canCreatePage && !showCreate ? (
              <button
                tabIndex={interactionBusy ? -1 : 0}
                type="button"
                className={cn(btnCls, 'mt-1')}
                disabled={interactionBusy}
                onClick={openCreate}
              >
                <PlusIcon className="h-3.5 w-3.5" /> New page
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        /* shrink-0: on phones the module scrolls as one column, and a
           shrinkable editor would squeeze into what the library left. */
        <div className="flex min-h-0 min-w-0 shrink-0 flex-col md:shrink">
          <PageEditorHeader
            draft={draft}
            savedSlug={savedSlug}
            liveSlug={liveSlug}
            isHeroPage={isHeroPage}
            isDirty={isDirty}
            hasPendingChanges={hasPendingChanges}
            blockDataValid={blockDataValid}
            metadataValid={metadataValid}
            mutationBusy={mutationBusy}
            interactionBusy={interactionBusy}
            editorReadOnly={editorReadOnly}
            creating={creating}
            saving={saving}
            publishing={publishing}
            unpublishing={unpublishing}
            deleting={deleting}
            canCreatePage={canCreatePage}
            canEditPage={canEditPage}
            canDeletePage={canDeletePage}
            hasDetailHost={hasDetailHost}
            detailOpen={detailOpen}
            iconBtnCls={iconBtnCls}
            onJumpToBlocks={() => {
              outlinePaneRef.current?.scrollIntoView({ block: 'start' });
              outlinePaneRef.current?.focus({ preventScroll: true });
            }}
            onOpenDetails={openPageDetails}
            onDuplicate={() => void duplicate()}
            onRequestDelete={() => setConfirmDelete(true)}
            onRequestPublish={() => setConfirmPublish(true)}
            onRequestUnpublish={() => setConfirmUnpublish(true)}
            onSave={() => void saveDraft()}
          />

          <div className="min-h-0 flex-1 overflow-y-auto xl:grid xl:grid-cols-[minmax(0,1fr)_19rem] xl:overflow-hidden">
            <PageEditorPane
              editorPaneRef={editorPaneRef}
              draft={draft}
              revisionConflict={revisionConflict}
              interactionBusy={interactionBusy}
              editorReadOnly={editorReadOnly}
              canEditPage={canEditPage}
              isHeroPage={isHeroPage}
              blockDataValid={blockDataValid}
              pageComposeMode={pageComposeMode}
              selectedBlock={selectedBlock}
              onReloadPage={() => void open(draft.id, false, true)}
              onUpdateDraft={setDraft}
              onToggleComposeMode={() =>
                setPageComposeMode((prev) => (prev === 'blockEditor' ? 'preview' : 'blockEditor'))
              }
              onAddBlock={addBlock}
              onComposerChange={(nextNodes, nextSelectedId) => {
                updateRoot(nextNodes);
                // Typing keeps the inspector on its block; only a removed one moves it.
                setSelectedBlockId(nextSelectedId);
              }}
            />

            <PageBlockOutlinePane
              outlinePaneRef={outlinePaneRef}
              draft={draft}
              flatBlocks={flatBlocks}
              selectedBlockId={selectedBlockId}
              selectedBlock={selectedBlock}
              selectedBlockParentId={selectedBlockParentId}
              interactionBusy={interactionBusy}
              editorReadOnly={editorReadOnly}
              blockDataValid={blockDataValid}
              onBackToPage={() => {
                editorPaneRef.current?.scrollIntoView({ block: 'start' });
                editorPaneRef.current?.focus({ preventScroll: true });
              }}
              onSelectBlock={setSelectedBlockId}
              onUpdateRoot={updateRoot}
              onRequestRemoveBlock={(id, label, nestedCount) => {
                if (nestedCount > 0) {
                  setPendingBlockRemoval({ id, label, nestedCount });
                  return;
                }
                removeBlock(id);
              }}
              onBlockDataValidityChange={setBlockDataValid}
              onInvalidBlockNotice={(message) => toast(message, 'bad')}
            />
          </div>
        </div>
      )}

      <PageConfirmDialogs
        draft={draft}
        isHeroPage={isHeroPage}
        canEditPage={canEditPage}
        canDeletePage={canDeletePage}
        confirmPublish={confirmPublish}
        confirmUnpublish={confirmUnpublish}
        confirmDelete={confirmDelete}
        pendingDiscard={pendingDiscard}
        pendingBlockRemoval={pendingBlockRemoval}
        onClosePublish={() => setConfirmPublish(false)}
        onConfirmPublish={() => transitionPublishState('publish')}
        onCloseUnpublish={() => setConfirmUnpublish(false)}
        onConfirmUnpublish={() => transitionPublishState('unpublish')}
        onCloseDelete={() => setConfirmDelete(false)}
        onConfirmDelete={() => deleteDraft()}
        onCloseDiscard={() => setPendingDiscard(null)}
        onConfirmDiscard={(next) => {
          if (next.kind === 'create') void create(true);
          else void open(next.id, true, next.forceReload);
        }}
        onCloseBlockRemoval={() => setPendingBlockRemoval(null)}
        onConfirmBlockRemoval={removeBlock}
      />
    </div>
  );
}

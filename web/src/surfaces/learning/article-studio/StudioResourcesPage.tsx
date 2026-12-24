import { useMemo, useRef, useState } from 'react';
import { announce } from '@linearbits/sdk/ui';
import {
  FREE_RESOURCES,
  RESOURCE_LANES,
  filterFreeResources,
  isGithubResource,
  type FreeResource,
} from './freeResources';
import {
  deleteStudioResource,
  localResourceFromDraft,
  rememberResourceLibrary,
  saveStudioResource,
  setStudioResourceArchived,
  type ResourceDraft,
} from './resourceLibrary';
import {
  archiveFields,
  deleteMemberCreativeDocument,
  isArchivedDocument,
  saveMemberCreativeDocument,
  setMemberCreativeDocumentArchived,
} from './memberCreativeDocuments';
import { StudioResourceShelves } from './StudioResourceCard';
import { StudioResourceEditor } from './StudioResourceEditor';
import { StudioResourcesMast, StudioResourcesToolbar } from './StudioResourcesToolbar';
import {
  EMPTY_RESOURCE_DRAFT,
  type ResourceDraftField,
  cleanResourceDraft,
  draftFromResource,
  resourceEmptyMessage,
  resourceSyncLabel,
  sameResourceDraft,
} from './resourceDraft';
import { useResourceFilters } from './useResourceFilters';
import { useResourceLibrary } from './useResourceLibrary';
import { focusWasLost, useDiscardGuard, usePageKey, type LeaveGuard } from './viewerHooks';

/** `opened` is the draft as the form opened, so leaving asks only when something changed. */
type EditorState = { draft: ResourceDraft; opened: ResourceDraft } & (
  { mode: 'create' } | { mode: 'edit'; id: string }
);

const DISCARD_QUESTION = 'Your changes to this link will be lost.';

export function StudioResourcesPage({
  memberAccountId,
  onLeaveGuardChange,
}: {
  memberAccountId?: string | null | undefined;
  /** Receives a guard the host asks before leaving: false while the link form holds unsaved edits. */
  onLeaveGuardChange?: ((guard: LeaveGuard | null) => void) | undefined;
} = {}) {
  const { resources, setResources, privateIds, setPrivateIds, sync, setSync } =
    useResourceLibrary(memberAccountId);
  const {
    query,
    setQuery,
    lane,
    setLane,
    githubOnly,
    setGithubOnly,
    showArchived,
    setShowArchived,
    narrowed,
    clearFilters,
  } = useResourceFilters();
  const [archivingIds, setArchivingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [errorField, setErrorField] = useState<ResourceDraftField | null>(null);
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // The control that opened the form, where focus goes back when it closes.
  const openerRef = useRef<HTMLElement | null>(null);

  const editorDirty = editor !== null && !sameResourceDraft(editor.draft, editor.opened);
  const confirmDiscard = useDiscardGuard(editorDirty, DISCARD_QUESTION, onLeaveGuardChange);

  // Archived links leave every shelf and stay readable under Archived.
  const working = useMemo(() => resources.filter((item) => !isArchivedDocument(item)), [resources]);
  const archivedCount = resources.length - working.length;
  const results = useMemo(
    () =>
      filterFreeResources(
        query,
        lane,
        githubOnly,
        showArchived ? resources.filter(isArchivedDocument) : working,
      ),
    [query, lane, githubOnly, resources, working, showArchived],
  );
  const githubCount = useMemo(() => working.filter(isGithubResource).length, [working]);
  const pendingCount = useMemo(
    () => resources.filter((item) => item.id.startsWith('local-')).length,
    [resources],
  );
  const shelves = useMemo(
    () =>
      RESOURCE_LANES.map((item) => ({
        ...item,
        rows: results.filter((resource) => resource.lane === item.id),
      })).filter((shelf) => shelf.rows.length > 0),
    [results],
  );

  // Every change applies to the list as it is now, not as it was when a slower save started.
  const keep = (change: (current: FreeResource[]) => FreeResource[]) =>
    setResources((current) => {
      const next = change(current);
      if (!memberAccountId) rememberResourceLibrary(next);
      return next;
    });
  // Swaps one saved link into the current list, not the list a slower save saw
  // when it started, so overlapping archives never undo each other.
  const keepSaved = (saved: FreeResource) =>
    keep((current) => current.map((item) => (item.id === saved.id ? saved : item)));
  const setArchiving = (id: string, busy: boolean) =>
    setArchivingIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  const startEditing = async (next: EditorState) => {
    const active = document.activeElement;
    if (editorDirty && !(await confirmDiscard())) return;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setFormError('');
    setErrorField(null);
    setConfirmRemoveId(null);
    setEditor(next);
  };

  const focusLibraryHeading = () => headingRef.current?.focus();
  const savedCardLink = (id: string) => () =>
    rootRef.current?.querySelector<HTMLElement>(`[data-testid="yt-resource-${id}"] h4 a`);

  /** Closes the form; focus lands on `target` when given and on screen, else on the opener. */
  const closeEditor = (target?: () => HTMLElement | null | undefined) => {
    setEditor(null);
    setErrorField(null);
    window.requestAnimationFrame(() => {
      const opener = openerRef.current;
      const next = target?.() ?? (opener?.isConnected ? opener : null);
      if (next) next.focus();
      else if (focusWasLost()) focusLibraryHeading();
    });
  };

  const openCreate = () => {
    const draft = { ...EMPTY_RESOURCE_DRAFT, lane: lane === 'all' ? 'ideas' : lane };
    void startEditing({ mode: 'create', draft, opened: draft });
  };
  usePageKey('n', openCreate, editor === null);

  const patchDraft = (patch: Partial<ResourceDraft>) =>
    setEditor((current) =>
      current ? { ...current, draft: { ...current.draft, ...patch } } : current,
    );

  const openEdit = (resource: FreeResource) => {
    const draft = draftFromResource(resource);
    void startEditing({ mode: 'edit', id: resource.id, draft, opened: draft });
  };

  const cancelEditor = async () => {
    if (!editorDirty || (await confirmDiscard())) closeEditor();
  };

  const submitEditor = async () => {
    if (!editor || saving) return;
    const cleaned = cleanResourceDraft(editor.draft);
    if (!cleaned.ok) {
      setFormError(cleaned.error);
      setErrorField(cleaned.field);
      setInvalidAttempt((count) => count + 1);
      return;
    }
    const { draft } = cleaned;
    setSaving(true);
    setFormError('');
    setErrorField(null);
    if (memberAccountId) {
      try {
        // An edit keeps the link's archive state; the draft does not carry it.
        const prior =
          editor.mode === 'edit' ? resources.find((item) => item.id === editor.id) : undefined;
        const resource = {
          ...localResourceFromDraft(draft),
          ...archiveFields(prior),
          id: editor.mode === 'edit' ? editor.id : crypto.randomUUID(),
        };
        const saved = await saveMemberCreativeDocument(memberAccountId, 'resource', resource);
        setResources((current) => [...current.filter((item) => item.id !== saved.id), saved]);
        setPrivateIds((current) => new Set(current).add(saved.id));
        setSync('database');
        announce(`Saved “${draft.name}”.`);
        closeEditor(savedCardLink(saved.id));
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Could not save your link.');
      } finally {
        setSaving(false);
      }
      return;
    }
    const saved = await saveStudioResource(draft, editor.mode === 'edit' ? editor.id : undefined);
    setSaving(false);
    if (saved.ok) {
      const replaced = editor.mode === 'edit' ? editor.id : '';
      keep((current) => [
        ...current.filter((item) => item.id !== saved.resource.id && item.id !== replaced),
        saved.resource,
      ]);
      setSync(saved.persisted);
      announce(`Saved “${draft.name}”.`);
      closeEditor(savedCardLink(saved.resource.id));
      return;
    }
    if (saved.error === 'Could not reach the studio database.' && editor.mode === 'create') {
      const local = localResourceFromDraft(draft);
      keep((current) => [...current, local]);
      setSync('offline');
      announce(`Saved “${draft.name}” on this browser only.`);
      closeEditor(savedCardLink(local.id));
      return;
    }
    setFormError(saved.error);
  };

  const toggleArchived = async (resource: FreeResource) => {
    if (archivingIds.has(resource.id)) return;
    setArchiving(resource.id, true);
    setFormError('');
    if (!memberAccountId) {
      const saved = await setStudioResourceArchived(resource, !isArchivedDocument(resource));
      setArchiving(resource.id, false);
      if (!saved.ok) {
        setFormError(saved.error);
        return;
      }
      keepSaved(saved.resource);
      setSync(saved.persisted);
      settleLeftCard(isArchivedDocument(saved.resource) ? 'Archived' : 'Restored', resource);
      return;
    }
    try {
      const saved = await setMemberCreativeDocumentArchived(
        memberAccountId,
        'resource',
        resource,
        !isArchivedDocument(resource),
      );
      keepSaved(saved);
      settleLeftCard(isArchivedDocument(saved) ? 'Archived' : 'Restored', resource);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not update the archive.');
    } finally {
      setArchiving(resource.id, false);
    }
  };

  // An archived, restored or removed link leaves the shelves it was on, and the
  // focused control with it: say what happened and put focus on the library heading.
  const settleLeftCard = (outcome: 'Archived' | 'Restored' | 'Removed', resource: FreeResource) => {
    announce(`${outcome} “${resource.name}”.`);
    window.requestAnimationFrame(() => {
      if (focusWasLost()) focusLibraryHeading();
    });
  };

  const closeEditorFor = (id: string) =>
    setEditor((current) => (current?.mode === 'edit' && current.id === id ? null : current));

  const removeResource = async (resource: FreeResource) => {
    if (memberAccountId) {
      setSaving(true);
      try {
        await deleteMemberCreativeDocument(memberAccountId, 'resource', resource.id);
        const defaultResource = FREE_RESOURCES.find((item) => item.id === resource.id);
        keep((current) => {
          const rest = current.filter((item) => item.id !== resource.id);
          return defaultResource ? [...rest, defaultResource] : rest;
        });
        setPrivateIds((current) => {
          const next = new Set(current);
          next.delete(resource.id);
          return next;
        });
        setConfirmRemoveId(null);
        closeEditorFor(resource.id);
        settleLeftCard('Removed', resource);
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Could not remove your link.');
      } finally {
        setSaving(false);
      }
      return;
    }
    if (resource.id.startsWith('local-')) {
      keep((current) => current.filter((item) => item.id !== resource.id));
      setConfirmRemoveId(null);
      closeEditorFor(resource.id);
      settleLeftCard('Removed', resource);
      return;
    }
    setSaving(true);
    const removed = await deleteStudioResource(resource.id);
    setSaving(false);
    if (!removed.ok) {
      setFormError(removed.error);
      return;
    }
    keep((current) => current.filter((item) => item.id !== resource.id));
    setConfirmRemoveId(null);
    closeEditorFor(resource.id);
    settleLeftCard('Removed', resource);
  };

  return (
    <div className="yt-library" data-testid="yt-studio-resources" ref={rootRef}>
      <StudioResourcesMast
        member={Boolean(memberAccountId)}
        sync={sync}
        syncLabel={resourceSyncLabel(sync, pendingCount, Boolean(memberAccountId))}
        onAdd={openCreate}
        headingRef={headingRef}
      />

      {editor ? (
        <StudioResourceEditor
          mode={editor.mode}
          draft={editor.draft}
          libraryCount={resources.length}
          error={formError}
          errorField={errorField}
          invalidAttempt={invalidAttempt}
          saving={saving}
          onDraftChange={patchDraft}
          onCancel={() => void cancelEditor()}
          onSubmit={() => void submitEditor()}
        />
      ) : null}

      <StudioResourcesToolbar
        query={query}
        onQueryChange={setQuery}
        lane={lane}
        onLaneChange={setLane}
        workingCount={working.length}
        githubOnly={githubOnly}
        githubCount={githubCount}
        onToggleGithub={() => setGithubOnly(!githubOnly)}
        showArchived={showArchived}
        archivedCount={archivedCount}
        onToggleArchived={() => setShowArchived(!showArchived)}
        searchRef={searchRef}
      />

      {formError && !editor ? (
        <p className="yt-library-error" role="alert" data-testid="yt-resources-error">
          {formError}
        </p>
      ) : null}

      <StudioResourceShelves
        shelves={shelves}
        emptyMessage={resourceEmptyMessage({ query, narrowed, showArchived, archivedCount })}
        onShowAll={
          narrowed
            ? () => {
                clearFilters();
                searchRef.current?.focus();
              }
            : null
        }
        // Members archive their private links; admins any saved link.
        canArchive={(resource) =>
          memberAccountId ? privateIds.has(resource.id) : !resource.id.startsWith('local-')
        }
        canRemove={(resource) => !memberAccountId || privateIds.has(resource.id)}
        archivingIds={archivingIds}
        removingId={saving ? confirmRemoveId : null}
        confirmRemoveId={confirmRemoveId}
        onEdit={openEdit}
        onToggleArchived={(resource) => void toggleArchived(resource)}
        onAskRemove={(resource) => setConfirmRemoveId(resource.id)}
        onRemove={(resource) => void removeResource(resource)}
      />
    </div>
  );
}

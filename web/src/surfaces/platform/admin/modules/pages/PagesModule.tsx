import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  Download,
  ArrowUpLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  ListTree,
  Loader2,
  Lock,
  PanelRightOpen,
  PenLine,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  createAdminPage,
  deleteAdminPage,
  getAdminPage,
  getAdminSiteConfig,
  listAdminPages,
  publishAdminPage,
  unpublishAdminPage,
  updateAdminPage,
} from '@linearbits/shared/api/adminUsersApi';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { PageRenderer } from '@linearbits/shared/blocks/PageRenderer';
import { blockRegistry, getBlockPlugin } from '@linearbits/shared/blocks/registry';
import { SummaryBlockEditor } from '@admin/modules/content/SummaryBlockEditor';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { InfoButton } from '@admin/shell/InfoPopover';
import { READABLE_DATE_TIME, formatDateTime } from '@admin/lib/format';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  slugify,
  UnsavedPill,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { cn } from '@admin/lib/cn';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import {
  addChildBlock,
  BlockDataForm,
  findBlockInRoot,
  flattenBlockTree,
  insertAfterBlock,
  moveBlockInRoot,
  PageBlockComposer,
  patchBlockInRoot,
  removeBlockFromRoot,
} from './blockEditorForms';
import { isImeComposing } from '@/lib/utils/keyboard';

let blockSequence = 0;

/**
 * A block id no other block on the page holds. The server rejects a save with a
 * duplicate id, and ids built from the clock alone repeat within a millisecond —
 * including the ones a plugin's starter children are stamped with.
 */
function freshBlockId(pluginId: string): string {
  blockSequence += 1;
  return `${pluginId}-${Date.now().toString(36)}-${blockSequence.toString(36)}`;
}

function withFreshIds(node: BlockNode): BlockNode {
  return {
    ...node,
    id: freshBlockId(node.pluginId),
    ...(node.children ? { children: node.children.map(withFreshIds) } : {}),
  };
}

function newBlockNode(pluginId: string): BlockNode {
  const plugin = getBlockPlugin(pluginId);
  return {
    id: freshBlockId(pluginId),
    pluginId,
    data: { ...(plugin?.defaultData ?? {}) },
    ...(plugin?.createInitialChildren
      ? { children: plugin.createInitialChildren().map(withFreshIds) }
      : {}),
  };
}

// Page content can run to thousands of blocks and only changes identity when a
// block is edited, so its JSON is cached per object: a keystroke in the title,
// slug or summary no longer re-serializes the whole document for the dirty check.
const contentJsonCache = new WeakMap<object, string>();

function contentJson(content: PageRecord['content']): string {
  let json = contentJsonCache.get(content);
  if (json === undefined) {
    json = JSON.stringify(content);
    contentJsonCache.set(content, json);
  }
  return json;
}

/** Comparable only with other snapshots from this function. */
function pageSnapshot(page: PageRecord): string {
  return `${JSON.stringify([page.title, page.slug, page.summary ?? ''])}\n${contentJson(page.content)}`;
}

/** Id of the block that owns `blockId` as a direct child, or null at the root. */
function parentBlockId(root: BlockNode[], blockId: string): string | null {
  for (const node of root) {
    if (!node.children?.length) continue;
    if (node.children.some((child) => child.id === blockId)) return node.id;
    const nested = parentBlockId(node.children, blockId);
    if (nested) return nested;
  }
  return null;
}

const SNIPPET_FIELDS = [
  'title',
  'heading',
  'headline',
  'question',
  'label',
  'body',
  'text',
  'code',
];

/** A line of the block's own text, so an outline of ten "Text" rows can be told apart. */
function blockSnippet(node: BlockNode): string {
  for (const field of SNIPPET_FIELDS) {
    const value = node.data[field];
    if (typeof value === 'string' && value.trim()) {
      const line = value
        .replace(/[#*_`>]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return line.length > 80 ? `${line.slice(0, 79)}…` : line;
    }
  }
  return '';
}

function validPageSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/**
 * The page routes answer 409 for two different things: a stale revision, and a
 * slug another page already holds. Only the first is fixed by reloading; the
 * second is fixed by editing the slug, which a reload would throw away.
 */
function isSlugCollision(error: string): boolean {
  return /slug already exists/i.test(error);
}

/** First `<base>-N` the library is not already using — the recovery a slug collision needs. */
function nextFreeSlug(base: string, existing: PageRecord[]): string {
  const taken = new Set(existing.map((page) => page.slug));
  for (let suffix = 2; suffix <= 50; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Attempts before a duplicate gives up hunting for a free `-copy-N` slug. */
const DUPLICATE_SLUG_ATTEMPTS = 20;

/** `<slug>-copy`, then `<slug>-copy-2`, `-copy-3`… skipping slugs the library already holds. */
function duplicateSlugCandidates(
  slug: string,
  existing: readonly string[],
  limit = DUPLICATE_SLUG_ATTEMPTS,
): string[] {
  const base = `${slug.replace(/-copy(?:-\d+)?$/, '')}-copy`;
  const taken = new Set(existing);
  const out: string[] = [];
  for (let n = 1; out.length < limit && n < limit * 5; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(candidate)) out.push(candidate);
  }
  return out;
}

const PAGE_CSV_COLUMNS: readonly CsvColumn<PageRecord>[] = [
  { header: 'id', value: (page) => page.id },
  { header: 'slug', value: (page) => page.slug },
  { header: 'title', value: (page) => page.title },
  { header: 'summary', value: (page) => page.summary },
  { header: 'published', value: (page) => page.published },
  { header: 'created_at', value: (page) => page.created_at ?? '' },
  { header: 'updated_at', value: (page) => page.updated_at ?? '' },
];

const HERO_NOTICE =
  'The landing hero points at this page — the public homepage hero band goes blank until Config points somewhere else.';

type PageOperation = 'refresh' | 'open' | 'create' | 'save' | 'publish' | 'unpublish' | 'delete';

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
  const [pendingDiscard, setPendingDiscard] = useState<
    { kind: 'open'; id: string; forceReload: boolean } | { kind: 'create' } | null
  >(null);
  const [pendingBlockRemoval, setPendingBlockRemoval] = useState<{
    id: string;
    label: string;
    nestedCount: number;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [heroSlug, setHeroSlug] = useState('');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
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
      setCreateError('');
      setCreateOpen(true);
    }
    setCreateFocusRequest((n) => n + 1);
  };
  const closeCreate = () => {
    setCreateOpen(false);
    setNewTitle('');
    setNewSlug('');
    setCreateError('');
  };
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

  useEffect(() => {
    let alive = true;
    // Site config is full-admin only: an editor's 403 resolves to null and just
    // leaves the landing-hero badge off instead of failing the whole module.
    void getAdminSiteConfig()
      .then((config) => {
        if (alive) setHeroSlug(config?.homeHeroPageSlug?.trim() ?? '');
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const saveDraft = async () => {
    if (!draft || draft.published || !canEditPage || interactionBusy) return;
    if (!draft.updated_at) {
      toast('Reload this page before saving.', 'bad');
      return;
    }
    if (!blockDataValid) {
      toast('Fix invalid block JSON before saving.', 'bad');
      return;
    }
    if (!metadataValid) {
      toast('Add a title and use a lowercase, hyphenated page slug before saving.', 'bad');
      return;
    }
    const submitted = { ...draft, updated_at: draft.updated_at };
    const submittedSnapshot = pageSnapshot(submitted);
    if (!beginOperation('save')) return;
    setRevisionConflict('');
    setSaving(true);
    try {
      const res = await updateAdminPage(submitted.id, submitted);
      applyMutationResult(res, toast, {
        successMessage: 'Page saved',
        onSuccess: (data) => {
          syncPageInList(data);
          setRevisionConflict('');
          setLastSaved(pageSnapshot(data));
          setLiveSlug(data.published ? data.slug : null);
          setDraft((current) => {
            if (!current || current.id !== data.id) return current;
            return pageSnapshot(current) === submittedSnapshot ? data : current;
          });
        },
      });
      if (!res.ok && res.status === 409 && !isSlugCollision(res.error)) {
        setRevisionConflict(res.error);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Page could not be saved', 'bad');
    } finally {
      endOperation('save');
      setSaving(false);
    }
  };

  useAdminSaveShortcut(
    () => void saveDraft(),
    Boolean(draft) && isDirty && !editorReadOnly && blockDataValid && metadataValid,
  );

  const open = async (id: string, discardConfirmed = false, forceReload = false) => {
    if ((!forceReload && id === selectedId) || interactionBusy || operationInFlightRef.current)
      return;
    // The console's own dialog, not window.confirm: a browser that suppressed
    // dialogs on this origin turned the conflict banner's only recovery
    // control into a no-op.
    if (!discardConfirmed && hasPendingChanges) {
      setPendingDiscard({ kind: 'open', id, forceReload });
      return;
    }
    if (!beginOperation('open')) return;
    setOpeningId(id);
    try {
      const page = await getAdminPage(id);
      if (!page) {
        toast('Page could not be loaded', 'bad');
        return;
      }
      setSelectedId(id);
      setDraft(page);
      setLastSaved(pageSnapshot(page));
      setSelectedBlockId(page.content.root[0]?.id ?? null);
      setLiveSlug(page.published ? page.slug : null);
      setBlockDataValid(true);
      setRevisionConflict('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Page could not be loaded', 'bad');
    } finally {
      endOperation('open');
      setOpeningId(null);
    }
  };

  const create = async (discardConfirmed = false) => {
    if (!canCreatePage || interactionBusy || operationInFlightRef.current) return;
    const title = newTitle.trim();
    if (!title) {
      toast('Enter a page title before creating', 'bad');
      createTitleRef.current?.focus();
      return;
    }
    if (!createSlugValid) {
      setCreateError('Use lowercase letters, numbers, and single hyphens.');
      return;
    }
    if (!discardConfirmed && hasPendingChanges) {
      setPendingDiscard({ kind: 'create' });
      return;
    }
    const baseSlug = createSlug || `page-${Date.now().toString(36)}`;
    if (!beginOperation('create')) return;
    setCreating(true);
    setCreateError('');
    try {
      const res = await createAdminPage({
        slug: baseSlug,
        title,
        content: { version: 1, root: [newBlockNode('hero')] },
      });
      if (!res.ok) {
        // The slug is derived from the title, so a collision has no recovery
        // until the operator is handed a free one to accept or edit.
        const suggestion = res.status === 409 ? nextFreeSlug(baseSlug, pages) : '';
        if (suggestion) setNewSlug(suggestion);
        const failure = suggestion
          ? `/pages/${baseSlug} is taken. Try “${suggestion}”.`
          : mutationErrorMessage(res);
        setCreateError(failure);
        // One failure, one message: applyMutationResult would toast the raw
        // server error the suggestion was written to replace.
        toast(failure, 'bad');
        return;
      }
      applyMutationResult(res, toast, {
        successMessage: 'Page created',
        onSuccess: (data) => {
          setNewTitle('');
          setNewSlug('');
          setCreateError('');
          setCreateOpen(false);
          setRevisionConflict('');
          setListFilter('all');
          syncPageInList(data);
          setSelectedId(data.id);
          setDraft(data);
          setLastSaved(pageSnapshot(data));
          setSelectedBlockId(data.content.root[0]?.id ?? null);
          setLiveSlug(data.published ? data.slug : null);
          // The discarded page's invalid raw block must not lock the new one.
          setBlockDataValid(true);
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err.message : 'Page could not be created';
      setCreateError(failure);
      toast(failure, 'bad');
    } finally {
      endOperation('create');
      setCreating(false);
    }
  };

  // A copy is always a new draft built from the saved page; unsaved edits stay
  // with the original rather than being smuggled into the duplicate.
  const duplicate = async () => {
    if (!draft || !canCreatePage || interactionBusy || operationInFlightRef.current) return;
    if (hasPendingChanges) {
      toast('Save or discard this page’s changes before duplicating it.', 'bad');
      return;
    }
    if (!beginOperation('create')) return;
    setCreating(true);
    const source = draft;
    const content = { ...source.content, root: source.content.root.map(withFreshIds) };
    try {
      let lastFailure = '';
      for (const slug of duplicateSlugCandidates(
        source.slug,
        pages.map((page) => page.slug),
      )) {
        const res = await createAdminPage({
          slug,
          title: `${source.title} (copy)`,
          summary: source.summary ?? '',
          content,
        });
        if (!res.ok && res.status === 409) {
          lastFailure = mutationErrorMessage(res);
          continue;
        }
        applyMutationResult(res, toast, {
          successMessage: `Duplicated as /pages/${slug}`,
          onSuccess: (data) => {
            setRevisionConflict('');
            setListFilter('all');
            syncPageInList(data);
            setSelectedId(data.id);
            setDraft(data);
            setLastSaved(pageSnapshot(data));
            setSelectedBlockId(data.content.root[0]?.id ?? null);
            setLiveSlug(data.published ? data.slug : null);
            setBlockDataValid(true);
          },
        });
        return;
      }
      toast(lastFailure || 'No free slug for the copy — rename the page and try again.', 'bad');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Page could not be duplicated', 'bad');
    } finally {
      endOperation('create');
      setCreating(false);
    }
  };

  const publishDraft = async () => {
    if (!draft || draft.published || !canEditPage || interactionBusy) return;
    if (!draft.updated_at) {
      toast('Reload this page before publishing.', 'bad');
      return;
    }
    if (isDirty || !blockDataValid) {
      toast(
        blockDataValid
          ? 'Save page changes before publishing.'
          : 'Fix invalid block JSON before publishing.',
        'bad',
      );
      return;
    }
    if (!metadataValid) {
      toast('Add a title and valid page slug before publishing.', 'bad');
      return;
    }
    const submitted = { ...draft, updated_at: draft.updated_at };
    const submittedSnapshot = pageSnapshot(submitted);
    if (!beginOperation('publish')) return;
    setRevisionConflict('');
    setPublishing(true);
    try {
      const res = await publishAdminPage(submitted.id, submitted.updated_at);
      if (!res.ok) {
        if (res.status === 409) setRevisionConflict(res.error);
        throw new Error(res.error);
      }
      applyMutationResult(res, toast, {
        successMessage: 'Page published',
        onSuccess: (data) => {
          setConfirmPublish(false);
          setListFilter((current) => (current === 'draft' ? 'live' : current));
          setRevisionConflict('');
          syncPageInList(data);
          setLastSaved(pageSnapshot(data));
          setLiveSlug(data.slug);
          setDraft((current) => {
            if (!current || current.id !== data.id) return current;
            return pageSnapshot(current) === submittedSnapshot
              ? data
              : {
                  ...current,
                  published: data.published,
                  ...(data.updated_at ? { updated_at: data.updated_at } : {}),
                };
          });
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err : new Error('Page could not be published');
      toast(failure.message, 'bad');
      throw failure;
    } finally {
      endOperation('publish');
      setPublishing(false);
    }
  };

  const unpublishDraft = async () => {
    if (!draft || !draft.published || !canEditPage || interactionBusy) return;
    if (!draft.updated_at) {
      toast('Reload this page before unpublishing.', 'bad');
      return;
    }
    if (isDirty || !blockDataValid) {
      toast(
        blockDataValid
          ? 'Save page changes before unpublishing.'
          : 'Fix invalid block JSON before unpublishing.',
        'bad',
      );
      return;
    }
    const submitted = { ...draft, updated_at: draft.updated_at };
    const submittedSnapshot = pageSnapshot(submitted);
    if (!beginOperation('unpublish')) return;
    setRevisionConflict('');
    setUnpublishing(true);
    try {
      const res = await unpublishAdminPage(submitted.id, submitted.updated_at);
      if (!res.ok) {
        if (res.status === 409) setRevisionConflict(res.error);
        throw new Error(res.error);
      }
      applyMutationResult(res, toast, {
        successMessage: 'Page unpublished',
        onSuccess: (data) => {
          setConfirmUnpublish(false);
          setListFilter((current) => (current === 'live' ? 'draft' : current));
          setRevisionConflict('');
          syncPageInList(data);
          setLastSaved(pageSnapshot(data));
          setLiveSlug(null);
          setDraft((current) => {
            if (!current || current.id !== data.id) return current;
            return pageSnapshot(current) === submittedSnapshot
              ? data
              : {
                  ...current,
                  published: data.published,
                  ...(data.updated_at ? { updated_at: data.updated_at } : {}),
                };
          });
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err : new Error('Page could not be unpublished');
      toast(failure.message, 'bad');
      throw failure;
    } finally {
      endOperation('unpublish');
      setUnpublishing(false);
    }
  };

  const deleteDraft = async () => {
    if (!draft || !canDeletePage || interactionBusy) return;
    if (!draft.updated_at) {
      toast('Reload this page before deleting.', 'bad');
      return;
    }
    const deletingPage = { ...draft, updated_at: draft.updated_at };
    if (!beginOperation('delete')) return;
    setRevisionConflict('');
    setDeleting(true);
    try {
      const res = await deleteAdminPage(deletingPage.id, deletingPage.updated_at);
      if (!res.ok) {
        if (res.status === 409) setRevisionConflict(res.error);
        throw new Error(res.error);
      }
      applyMutationResult(res, toast, {
        successMessage: 'Page deleted',
        onSuccess: () => {
          setConfirmDelete(false);
          setPages((current) => current.filter((page) => page.id !== deletingPage.id));
          setDraft(null);
          setSelectedId(null);
          setLastSaved('');
          setSelectedBlockId(null);
          setLiveSlug(null);
          setBlockDataValid(true);
          setRevisionConflict('');
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err : new Error('Page could not be deleted');
      toast(failure.message, 'bad');
      throw failure;
    } finally {
      endOperation('delete');
      setDeleting(false);
    }
  };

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

  // The open page's record in the console's details sidebar: the saved
  // server state (ids, timestamps, public URL) the editor itself has no room for.
  const detailHost = useAdminDetail();
  const detailOwner = useId();
  const savedPage = draft ? (pages.find((page) => page.id === draft.id) ?? null) : null;
  const detailOpen = detailHost?.spec?.owner === detailOwner;
  const buildPageDetail = () => {
    if (!draft) return null;
    const record = savedPage ?? draft;
    const publicUrl = `${publicAppUrl()}/pages/${encodeURIComponent(record.slug)}`;
    const stamp = (iso?: string) => (iso ? formatDateTime(iso, READABLE_DATE_TIME) : null);
    return {
      key: draft.id,
      owner: detailOwner,
      title: record.title || 'Untitled page',
      subtitle: `/pages/${record.slug}`,
      icon: FileText,
      badges: (
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${record.published ? 'bg-[color:color-mix(in_srgb,var(--good)_15%,transparent)] text-good' : 'bg-panel2 text-ink3'}`}
        >
          {record.published ? 'Live' : 'Draft'}
        </span>
      ),
      body: (
        <>
          <AdminDetailSection
            title="Page"
            fields={[
              { label: 'Page id', value: <code className="break-all">{record.id}</code> },
              { label: 'Slug', value: <code>{record.slug}</code> },
              { label: 'Status', value: record.published ? 'Live' : 'Draft' },
              { label: 'Summary', value: record.summary || null, wide: true },
              {
                label: 'Public URL',
                value: record.published ? (
                  <a
                    className="break-all text-accent underline"
                    href={publicUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {publicUrl}
                  </a>
                ) : (
                  'Not public until published'
                ),
                wide: true,
              },
            ]}
          />
          <AdminDetailSection
            title="History"
            fields={[
              { label: 'Created', value: stamp(record.created_at) },
              { label: 'Last saved', value: stamp(record.updated_at) },
              { label: 'Unsaved edits', value: isDirty ? 'Yes — save to keep them' : 'None' },
            ]}
          />
          <AdminDetailSection
            title="Content"
            fields={[
              { label: 'Blocks in editor', value: flatBlocks.length.toLocaleString() },
              { label: 'Top-level blocks', value: draft.content.root.length.toLocaleString() },
              {
                label: 'Landing hero',
                value: isHeroPage ? 'The public homepage hero shows this page' : 'Not used',
              },
            ]}
          />
        </>
      ),
      actions: (
        <button
          type="button"
          className={btnCls}
          onClick={() => {
            void navigator.clipboard?.writeText(record.id).then(
              () => toast('Page id copied', 'good'),
              () => toast('Could not copy the page id', 'bad'),
            );
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Copy id
        </button>
      ),
    };
  };
  const buildPageDetailRef = useRef(buildPageDetail);
  buildPageDetailRef.current = buildPageDetail;
  const openPageDetails = () => {
    const spec = buildPageDetail();
    if (spec && detailHost) detailHost.open(spec);
  };
  // Keep an open record current after a save or publish, and close it when the
  // page it describes is no longer the one in the editor.
  const detailHostRef = useRef(detailHost);
  detailHostRef.current = detailHost;
  const draftId = draft?.id;
  const blockCount = flatBlocks.length;
  useEffect(() => {
    const host = detailHostRef.current;
    if (!detailOpen || !host) return;
    const spec = buildPageDetailRef.current();
    if (spec && host.spec?.key === spec.key) host.open(spec);
    else host.close();
  }, [detailOpen, draftId, savedPage, isHeroPage, isDirty, blockCount]);
  useEffect(
    () => () => {
      const host = detailHostRef.current;
      if (host?.spec?.owner === detailOwner) host.close();
    },
    [detailOwner],
  );

  if (loading && !draft) {
    return (
      <div className="grid h-full place-items-center" role="status" aria-live="polite">
        <Loader2 className="h-6 w-6 animate-spin text-ink3" aria-hidden="true" />
        <span className="sr-only">Loading pages</span>
      </div>
    );
  }

  const libraryFilters = [
    { id: 'all', count: pages.length },
    { id: 'live', count: liveCount },
    { id: 'draft', count: pages.length - liveCount },
  ] as const;
  const createKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !isImeComposing(e)) {
      e.preventDefault();
      void create();
    } else if (e.key === 'Escape' && !creating) {
      e.preventDefault();
      e.stopPropagation();
      closeCreate();
    }
  };
  const iconBtnCls = cn(btnCls, 'min-h-11 min-w-11 justify-center px-2 sm:min-h-8 sm:min-w-8');

  return (
    <div
      className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-[16rem_minmax(0,1fr)] md:overflow-hidden"
      aria-busy={interactionBusy}
    >
      <aside
        className="flex max-h-[70dvh] min-h-0 shrink-0 flex-col border-b border-edge bg-[color:color-mix(in_srgb,var(--surface)_55%,transparent)] md:max-h-none md:border-b-0 md:border-e"
        aria-label="Page library"
      >
        <div className="shrink-0 space-y-2 border-b border-edge p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-0.5">
              <p className="whitespace-nowrap text-sm font-semibold text-ink">
                Pages{' '}
                <span className="tabular-nums text-[color:color-mix(in_srgb,var(--text-3)_65%,transparent)]">
                  {filteredPages.length === pages.length
                    ? pages.length
                    : `${filteredPages.length}/${pages.length}`}
                </span>
              </p>
              <InfoButton
                label="About the page library"
                icon={FileText}
                info={{
                  title: 'Page library',
                  summary:
                    'Every block page the site serves under /pages/<slug>, live or draft. Open one to edit it beside the library.',
                  points: [
                    'New page asks for a title and an optional slug; the page starts as a draft.',
                    'Filter by live or draft and search by title or slug.',
                    'A live page is locked; unpublish it to edit, then republish.',
                    'Export CSV writes the listed rows after an audit entry is recorded.',
                  ],
                  note: 'Creating, editing and deleting each need their own Pages & Docs grant. Deleting the page the landing hero points at blanks the homepage hero band.',
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className={iconBtnCls}
                onClick={() => void refresh()}
                disabled={interactionBusy}
                aria-label="Refresh pages"
                title="Refresh pages"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              </button>
              <button
                type="button"
                className={iconBtnCls}
                onClick={() => void exportPages()}
                disabled={exporting || loading || filteredPages.length === 0}
                aria-label="Export pages CSV"
                title="Export the listed pages as CSV"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              {canCreatePage ? (
                <button
                  type="button"
                  className={cn(primaryBtnCls, 'min-h-11 px-2.5 sm:min-h-8')}
                  disabled={interactionBusy}
                  onClick={openCreate}
                  aria-label="Start a new page"
                  aria-expanded={showCreate}
                  title="New page"
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </button>
              ) : null}
            </div>
          </div>
          {showCreate ? (
            <div
              role="group"
              aria-label="New page"
              className="space-y-1.5 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-panel p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className={consoleChrome.metaLabel}>New page</p>
                {createOpen ? (
                  <button
                    type="button"
                    className="grid size-7 shrink-0 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink"
                    aria-label="Cancel new page"
                    title="Cancel (Esc)"
                    disabled={creating}
                    onClick={closeCreate}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <input
                ref={createTitleRef}
                className={inputCls}
                aria-label="New page title"
                value={newTitle}
                disabled={interactionBusy}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  setCreateError('');
                }}
                placeholder="Title"
                onKeyDown={createKeyDown}
              />
              <input
                className={cn(inputCls, 'font-mono text-[11px]')}
                aria-label="New page slug"
                value={newSlug}
                disabled={interactionBusy}
                aria-invalid={!createSlugValid}
                placeholder={derivedSlug || 'url-slug (optional)'}
                onChange={(e) => {
                  setNewSlug(e.target.value);
                  setCreateError('');
                }}
                onKeyDown={createKeyDown}
              />
              <p
                className={cn(
                  'break-all text-[10px] leading-4',
                  createError || !createSlugValid ? 'text-bad' : 'text-ink3',
                )}
                {...(createError ? { role: 'alert' as const } : {})}
              >
                {createError ||
                  (createSlugValid
                    ? `Creates /pages/${createSlug || 'page-…'}`
                    : 'Use lowercase letters, numbers, and single hyphens.')}
              </p>
              <button
                type="button"
                className={cn(primaryBtnCls, 'min-h-11 w-full justify-center sm:min-h-8')}
                disabled={interactionBusy || !newTitle.trim() || !createSlugValid}
                onClick={() => void create()}
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Create page
              </button>
            </div>
          ) : null}
          {/* Not gated on `interactionBusy` like its neighbours: filtering is a
              pure client-side read, and the rows it reveals are disabled anyway. */}
          <label className="relative block">
            <span className="sr-only">Search pages</span>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              type="search"
              className={cn(inputCls, 'pl-8')}
              aria-label="Search pages"
              placeholder="Search title or slug"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div
            role="group"
            aria-label="Filter pages by status"
            className="grid grid-cols-3 gap-0.5 rounded-lg border border-edge bg-panel2 p-0.5"
          >
            {libraryFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                className={cn(
                  'inline-flex min-h-11 items-center justify-center gap-1 rounded-md px-2 text-[11px] font-semibold capitalize transition sm:min-h-7',
                  listFilter === f.id
                    ? 'bg-panel text-ink shadow-theme-sm'
                    : 'text-ink3 hover:text-ink',
                )}
                aria-pressed={listFilter === f.id}
                disabled={interactionBusy}
                onClick={() => setListFilter(f.id)}
              >
                {f.id}
                <span aria-hidden="true" className="tabular-nums text-ink3">
                  {f.count}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {listError ? (
            <div
              className="mb-2 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-2 text-xs text-bad"
              role="alert"
            >
              <p>{listError}</p>
              <button
                type="button"
                className={`${btnCls} mt-2`}
                disabled={interactionBusy}
                onClick={() => void refresh()}
              >
                <RefreshCw className="h-3 w-3" /> Retry
              </button>
            </div>
          ) : null}
          {(() => {
            if (listError && filteredPages.length === 0) return null;
            if (!filteredPages.length) {
              const scope = listFilter === 'all' ? 'pages' : `${listFilter} pages`;
              return (
                <div className={consoleChrome.empty}>
                  <p className="font-semibold text-ink2">
                    {pages.length === 0
                      ? 'No pages yet.'
                      : query.trim()
                        ? `No ${scope} match “${query.trim()}”.`
                        : `No ${scope}.`}
                  </p>
                  <p className="text-[11px] text-ink3">
                    {pages.length === 0
                      ? canCreatePage
                        ? 'Give the first page a title above to create it.'
                        : 'Pages appear here once someone with create access adds one.'
                      : 'Change the search or status filter to see more pages.'}
                  </p>
                </div>
              );
            }
            return (
              <ul className="space-y-0.5">
                {filteredPages.map((p) => {
                  const selected = selectedId === p.id;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={cn(
                          'flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition sm:min-h-9',
                          selected
                            ? 'bg-[color:color-mix(in_srgb,var(--accent)_14%,transparent)] text-ink'
                            : 'text-ink2 hover:bg-panel2',
                        )}
                        onClick={() => void open(p.id)}
                        aria-busy={openingId === p.id}
                        aria-current={selected ? 'page' : undefined}
                        disabled={interactionBusy}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'size-1.5 shrink-0 rounded-full',
                            p.published
                              ? 'bg-good'
                              : 'bg-[color:color-mix(in_srgb,var(--text-3)_55%,transparent)]',
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              'block truncate text-xs',
                              selected ? 'font-semibold' : 'font-medium',
                            )}
                          >
                            {p.title}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-ink3">
                            /{p.slug}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'shrink-0 text-[10px] font-bold uppercase tracking-wide',
                            p.published ? 'text-good' : 'text-ink3',
                          )}
                        >
                          {openingId === p.id ? 'loading' : p.published ? 'live' : 'draft'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </div>
      </aside>

      {!draft ? (
        <section className="grid min-h-80 place-items-center p-3 md:min-h-0">
          <div className={cn(consoleChrome.empty, 'max-w-sm')}>
            <FileText
              className="h-6 w-6 text-[color:color-mix(in_srgb,var(--text-3)_60%,transparent)]"
              aria-hidden="true"
            />
            <p className="font-semibold text-ink">Select or create a page</p>
            <p className="text-[11px] text-ink3">
              Open a page from the library to edit its blocks, or start a new draft.
            </p>
            {canCreatePage && !showCreate ? (
              <button
                type="button"
                className={cn(btnCls, 'mt-1')}
                disabled={interactionBusy}
                onClick={openCreate}
              >
                <Plus className="h-3.5 w-3.5" /> New page
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          {/* shrink-0: on phones the module scrolls as one column, and a
              shrinkable editor would squeeze into what the library left. */}
          <div className="flex min-h-0 min-w-0 shrink-0 flex-col md:shrink">
            <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge bg-panel px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <h2 className="min-w-0 truncate text-sm font-semibold text-ink">
                    {draft.title || 'Untitled page'}
                  </h2>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                      draft.published
                        ? 'bg-[color:color-mix(in_srgb,var(--good)_15%,transparent)] text-good'
                        : 'bg-panel2 text-ink3',
                    )}
                  >
                    {draft.published ? 'Live' : 'Draft'}
                  </span>
                  {isHeroPage ? (
                    <span className="rounded-full bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-accent">
                      Used by the landing hero
                    </span>
                  ) : null}
                  {isDirty ? <UnsavedPill /> : null}
                  {mutationBusy ? (
                    <span
                      className="inline-flex items-center gap-1 text-xs font-semibold text-ink3"
                      role="status"
                      aria-live="polite"
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      {deleting
                        ? 'Deleting…'
                        : publishing
                          ? 'Publishing…'
                          : unpublishing
                            ? 'Unpublishing…'
                            : 'Saving…'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-ink3">
                  <span className="font-mono">/pages/{savedSlug || draft.slug}</span>
                  {liveSlug ? null : (
                    <>
                      {' · '}
                      <span>Publish this page to open its public URL.</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className={cn(btnCls, 'xl:hidden')}
                  onClick={() => {
                    outlinePaneRef.current?.scrollIntoView({ block: 'start' });
                    outlinePaneRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <ListTree className="h-3.5 w-3.5" aria-hidden="true" /> Edit blocks
                </button>
                {detailHost ? (
                  <button
                    type="button"
                    className={iconBtnCls}
                    aria-label="Details"
                    aria-pressed={detailOpen}
                    title="Open this page's record in the details sidebar"
                    onClick={openPageDetails}
                  >
                    <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
                {canCreatePage ? (
                  <button
                    type="button"
                    className={iconBtnCls}
                    aria-label="Duplicate page"
                    disabled={interactionBusy || hasPendingChanges}
                    title={
                      hasPendingChanges ? 'Save page changes before duplicating' : 'Duplicate page'
                    }
                    onClick={() => void duplicate()}
                  >
                    {creating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : null}
                {canDeletePage ? (
                  <button
                    type="button"
                    className={cn(
                      dangerCls,
                      'min-h-11 min-w-11 justify-center px-2 sm:min-h-8 sm:min-w-8',
                    )}
                    aria-label="Delete page"
                    title="Delete page"
                    disabled={interactionBusy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    {deleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : null}
                {/* No disabled stand-in when the page is unpublished: a styled
                    span is skipped by the keyboard and its `title` never reaches
                    assistive tech. The line under the title says why the link
                    is missing, inside the reading order. */}
                {liveSlug ? (
                  <a
                    className={btnCls}
                    href={`${publicAppUrl()}/pages/${encodeURIComponent(liveSlug)}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="View live page"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> View live
                  </a>
                ) : null}
                {canEditPage ? (
                  draft.published ? (
                    <button
                      type="button"
                      className={btnCls}
                      disabled={interactionBusy || isDirty || !blockDataValid}
                      title={
                        !blockDataValid
                          ? 'Fix invalid block JSON before unpublishing'
                          : isDirty
                            ? 'Save page changes before unpublishing'
                            : undefined
                      }
                      onClick={() => setConfirmUnpublish(true)}
                    >
                      {unpublishing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Unpublish
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={btnCls}
                      disabled={interactionBusy || isDirty || !blockDataValid || !metadataValid}
                      title={
                        !blockDataValid
                          ? 'Fix invalid block JSON before publishing'
                          : !metadataValid
                            ? 'Add a title and valid page slug before publishing'
                            : isDirty
                              ? 'Save page changes before publishing'
                              : undefined
                      }
                      onClick={() => setConfirmPublish(true)}
                    >
                      {publishing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Publish
                    </button>
                  )
                ) : null}
                {canEditPage ? (
                  <button
                    type="button"
                    className={primaryBtnCls}
                    disabled={editorReadOnly || !isDirty || !blockDataValid || !metadataValid}
                    onClick={() => void saveDraft()}
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}{' '}
                    Save
                  </button>
                ) : null}
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto xl:grid xl:grid-cols-[minmax(0,1fr)_19rem] xl:overflow-hidden">
              <section
                ref={editorPaneRef}
                tabIndex={-1}
                aria-label="Page editor"
                className="min-h-0 min-w-0 bg-[color:color-mix(in_srgb,var(--bg)_40%,transparent)] p-4 xl:overflow-y-auto"
              >
                <div className="mx-auto max-w-3xl space-y-4">
                  {revisionConflict ? (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-2 text-xs text-ink2"
                      role="alert"
                    >
                      <span>{revisionConflict}</span>
                      <button
                        type="button"
                        className={btnCls}
                        disabled={interactionBusy}
                        onClick={() => void open(draft.id, false, true)}
                      >
                        Discard my changes and reload
                      </button>
                    </div>
                  ) : null}
                  {draft.published ? (
                    <p className="flex items-start gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-ink2">
                      <Lock className="mt-0.5 h-3 w-3 shrink-0 text-good" aria-hidden="true" />
                      <span>
                        This page is live, so its content is locked. Unpublish it to edit — the page
                        goes offline until you republish it.
                      </span>
                    </p>
                  ) : !canEditPage ? (
                    <p className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-[11px] text-ink3">
                      You have read-only access to this page.
                    </p>
                  ) : null}
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                    <Field label="Title">
                      <input
                        className={inputCls}
                        value={draft.title}
                        disabled={editorReadOnly}
                        aria-invalid={!draft.title.trim()}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      />
                    </Field>
                    <div>
                      <Field label="Slug">
                        <input
                          className={cn(inputCls, 'font-mono')}
                          value={draft.slug}
                          disabled={editorReadOnly}
                          aria-invalid={!validPageSlug(draft.slug)}
                          aria-describedby="page-slug-help"
                          onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                        />
                      </Field>
                      <p
                        id="page-slug-help"
                        className={cn(
                          'mt-1 text-[11px]',
                          validPageSlug(draft.slug) ? 'text-ink3' : 'text-bad',
                        )}
                      >
                        Use lowercase letters, numbers, and single hyphens.
                        {isHeroPage
                          ? ' The landing hero points at this slug — renaming it blanks the public homepage hero.'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <Field label="Summary">
                    <SummaryBlockEditor
                      value={draft.summary ?? ''}
                      disabled={editorReadOnly}
                      minHeightClass="min-h-[56px]"
                      placeholder="Short description for listings"
                      onChange={(summary) => setDraft({ ...draft, summary })}
                    />
                  </Field>
                  <section className="overflow-hidden rounded-lg border border-edge bg-panel">
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {pageComposeMode === 'blockEditor' ? 'Block Editor' : 'Preview'}
                        </p>
                        <p className="text-[11px] text-ink3">Links stay inside Admin</p>
                      </div>
                      <button
                        type="button"
                        className={btnCls}
                        // Only entering the editor needs a writable page: publishing,
                        // or opening a live page, from the block editor otherwise
                        // left the way back to the preview disabled.
                        disabled={
                          pageComposeMode === 'preview' && (editorReadOnly || !blockDataValid)
                        }
                        aria-pressed={pageComposeMode === 'blockEditor'}
                        onClick={() =>
                          setPageComposeMode((prev) =>
                            prev === 'blockEditor' ? 'preview' : 'blockEditor',
                          )
                        }
                      >
                        {pageComposeMode === 'blockEditor' ? (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {pageComposeMode === 'blockEditor'
                          ? 'Show Preview'
                          : 'Write in Block Editor'}
                      </button>
                    </header>
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)] px-3 py-2">
                      <span className={cn(consoleChrome.metaLabel, 'me-1')}>Add block</span>
                      {blockRegistry.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className={cn(btnCls, 'min-h-7 px-2 text-[11px]')}
                          disabled={editorReadOnly || !blockDataValid}
                          onClick={() => addBlock(b.id)}
                        >
                          + {b.title}
                        </button>
                      ))}
                      {selectedBlock ? (
                        <p className="basis-full text-[11px] text-ink3">
                          {selectedBlock.pluginId === 'container'
                            ? 'New blocks are added inside the selected container.'
                            : 'New blocks are added after the selected block.'}
                        </p>
                      ) : null}
                    </div>
                    <div className="p-3">
                      {pageComposeMode === 'blockEditor' ? (
                        <PageBlockComposer
                          key={draft.id}
                          root={draft.content.root}
                          readOnly={editorReadOnly}
                          makeId={freshBlockId}
                          onChange={(nextNodes) => {
                            updateRoot(nextNodes);
                            // Typing keeps the inspector on its block; only a removed one moves it.
                            setSelectedBlockId((prev) =>
                              prev && findBlockInRoot(nextNodes, prev)
                                ? prev
                                : (nextNodes[0]?.id ?? null),
                            );
                          }}
                        />
                      ) : (
                        <PageRenderer nodes={draft.content.root} mode="edit" />
                      )}
                    </div>
                  </section>
                </div>
              </section>

              <aside
                ref={outlinePaneRef}
                tabIndex={-1}
                className="min-h-0 border-t border-edge bg-[color:color-mix(in_srgb,var(--surface)_55%,transparent)] p-3 xl:overflow-y-auto xl:border-s xl:border-t-0"
                aria-label="Block outline"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">
                    Blocks{' '}
                    <span className="tabular-nums text-[color:color-mix(in_srgb,var(--text-3)_65%,transparent)]">
                      {flatBlocks.length}
                    </span>
                  </h2>
                  <button
                    type="button"
                    className={cn(btnCls, 'xl:hidden')}
                    onClick={() => {
                      editorPaneRef.current?.scrollIntoView({ block: 'start' });
                      editorPaneRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    Back to page
                  </button>
                </div>
                {flatBlocks.length === 0 ? (
                  <p className="mb-3 text-xs text-ink3">
                    No blocks yet — add one from the page editor.
                  </p>
                ) : null}
                <ul className="mb-4 space-y-1">
                  {flatBlocks.map(({ node, depth, index, siblingCount }) => {
                    const plugin = getBlockPlugin(node.pluginId);
                    const label = plugin?.title ?? node.pluginId;
                    const snippet = blockSnippet(node);
                    return (
                      <li
                        key={node.id}
                        className="flex items-center gap-1"
                        style={{ paddingLeft: depth * 12 }}
                      >
                        <button
                          type="button"
                          className={`min-h-11 min-w-0 flex-1 rounded-lg px-2 py-1 text-left text-xs sm:min-h-9 ${selectedBlockId === node.id ? 'bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] text-accent' : 'text-ink2 hover:bg-panel2'}`}
                          disabled={interactionBusy}
                          onClick={() => {
                            if (!blockDataValid && selectedBlockId !== node.id) {
                              toast(
                                'Fix invalid block JSON before selecting another block.',
                                'bad',
                              );
                              return;
                            }
                            setSelectedBlockId(node.id);
                          }}
                        >
                          <span data-block-label className="block truncate font-medium">
                            {label}
                          </span>
                          {snippet ? (
                            <span
                              aria-hidden="true"
                              className="block truncate text-[10px] text-ink3"
                            >
                              {snippet}
                            </span>
                          ) : null}
                        </button>
                        <button
                          type="button"
                          className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink sm:size-8"
                          aria-label={`Move ${label} up`}
                          title={`Move ${label} up`}
                          disabled={editorReadOnly || !blockDataValid || index === 0}
                          onClick={() =>
                            updateRoot(moveBlockInRoot(draft.content.root, node.id, -1))
                          }
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink sm:size-8"
                          aria-label={`Move ${label} down`}
                          title={`Move ${label} down`}
                          disabled={editorReadOnly || !blockDataValid || index === siblingCount - 1}
                          onClick={() =>
                            updateRoot(moveBlockInRoot(draft.content.root, node.id, 1))
                          }
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] hover:text-bad sm:size-8"
                          aria-label={`Remove ${label}`}
                          title={`Remove ${label}`}
                          disabled={editorReadOnly || !blockDataValid}
                          onClick={() => {
                            const nestedCount = node.children?.length
                              ? flattenBlockTree(node.children).length
                              : 0;
                            if (nestedCount > 0) {
                              setPendingBlockRemoval({ id: node.id, label, nestedCount });
                              return;
                            }
                            removeBlock(node.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {selectedBlock ? (
                  <div className="space-y-2 border-t border-edge pt-3">
                    <h3 className="text-sm font-semibold text-ink">
                      Edit ·{' '}
                      {getBlockPlugin(selectedBlock.pluginId)?.title ?? selectedBlock.pluginId}
                    </h3>
                    {selectedBlockParentId ? (
                      <button
                        type="button"
                        className={btnCls}
                        disabled={editorReadOnly || !blockDataValid}
                        onClick={() =>
                          updateRoot(
                            insertAfterBlock(
                              removeBlockFromRoot(draft.content.root, selectedBlock.id),
                              selectedBlockParentId,
                              selectedBlock,
                            ),
                          )
                        }
                      >
                        <ArrowUpLeft className="h-3.5 w-3.5" /> Move out of container
                      </button>
                    ) : null}
                    <fieldset disabled={editorReadOnly}>
                      <BlockDataForm
                        node={selectedBlock}
                        onChange={(patch, mode) => {
                          updateRoot(
                            patchBlockInRoot(
                              draft.content.root,
                              selectedBlock.id,
                              patch,
                              mode === 'replace',
                            ),
                          );
                        }}
                        onValidityChange={setBlockDataValid}
                        onRequestClose={() => {
                          if (!blockDataValid) {
                            toast('Fix invalid block JSON before closing the editor.', 'bad');
                            return;
                          }
                          setSelectedBlockId(null);
                        }}
                      />
                    </fieldset>
                  </div>
                ) : (
                  <p className="text-xs text-ink3">Select a block to edit its fields.</p>
                )}
              </aside>
            </div>
          </div>

          {canEditPage ? (
            <>
              <ConfirmDialog
                open={confirmPublish}
                onClose={() => setConfirmPublish(false)}
                title="Publish this page?"
                description={`“${draft.title}” becomes public at ${publicAppUrl()}/pages/${draft.slug} for every visitor.`}
                confirmLabel="Publish page"
                onConfirm={() => publishDraft()}
              />
              <ConfirmDialog
                open={confirmUnpublish}
                onClose={() => setConfirmUnpublish(false)}
                title="Unpublish this page?"
                // Front-loaded: the shell truncates a dialog description to one
                // line, so the visitor-facing consequence has to come first.
                description={`${publicAppUrl()}/pages/${draft.slug} starts returning 404 for visitors.${isHeroPage ? ` ${HERO_NOTICE}` : ''}`}
                confirmLabel="Unpublish page"
                onConfirm={() => unpublishDraft()}
              />
            </>
          ) : null}

          {canDeletePage ? (
            <ConfirmDialog
              open={confirmDelete}
              onClose={() => setConfirmDelete(false)}
              title="Delete this page?"
              description={`${draft.published ? `This page is LIVE at ${publicAppUrl()}/pages/${draft.slug} and will start returning 404 for visitors. ` : ''}This permanently removes “${draft.title}” (/pages/${draft.slug}). This cannot be undone.${isHeroPage ? ` ${HERO_NOTICE}` : ''}`}
              confirmLabel="Delete"
              destructive
              onConfirm={() => deleteDraft()}
            />
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={pendingDiscard !== null}
        onClose={() => setPendingDiscard(null)}
        title="Discard unsaved page changes?"
        description="The edits you have not saved on this page are lost."
        confirmLabel="Discard and continue"
        destructive
        onConfirm={() => {
          const next = pendingDiscard;
          setPendingDiscard(null);
          if (!next) return;
          if (next.kind === 'create') void create(true);
          else void open(next.id, true, next.forceReload);
        }}
      />

      <ConfirmDialog
        open={pendingBlockRemoval !== null}
        onClose={() => setPendingBlockRemoval(null)}
        title={
          pendingBlockRemoval
            ? `Remove ${pendingBlockRemoval.label} and ${pendingBlockRemoval.nestedCount} nested ${pendingBlockRemoval.nestedCount === 1 ? 'block' : 'blocks'}?`
            : ''
        }
        description="The nested blocks are removed with it. Nothing is saved until you press Save."
        confirmLabel="Remove blocks"
        destructive
        onConfirm={() => {
          const next = pendingBlockRemoval;
          setPendingBlockRemoval(null);
          if (next) removeBlock(next.id);
        }}
      />
    </div>
  );
}

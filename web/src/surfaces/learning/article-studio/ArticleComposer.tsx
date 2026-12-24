import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { blocksFromJson, type Block } from '@/hooks/blockEditor';
import { replaceAppUrl } from '@/hooks/appRoute';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { bundledArticleQuery, localArticle } from './catalog';
import {
  createStarterArticleDraft,
  editorJsonToDoc,
  estimateReadingMinutes,
  evaluateArticleContract,
  getCustomArticle,
  importArticleMarkdown,
} from './articleDrafts';
import {
  ARTICLE_EDITORIAL_TEMPLATES,
  type ArticleEditorialTemplate,
  createEditorialTemplateArticle,
} from './articleStarterTemplates';
import { ARTICLE_BLOCK, docToArticleBlocks } from './articleDocFormat';
import { registerArticleBlocks } from './articleBlockPlugins';
import { ArticleBoundary } from './ArticleBoundary';
import { ArticleContractBanner } from './ArticleContractBanner';
import { ArticleCoverUpload } from './ArticleCoverUpload';
import { ArticleExportImportPanel } from './ArticleExportImportPanel';
import {
  type ComposerTab,
  ComposerSaveBanner,
  ComposerToolbar,
  composerPanelProps,
} from './ComposerParts';
import { Reader } from './ArticleReader';
import { articleHref, articlesRoot } from './shared';
import {
  type ComposerFields,
  compileComposerArticle,
  composerSnapshot,
  fieldsFromArticle,
} from './composerModel';
import {
  appendEditorBlocks,
  calloutBlock,
  markdownImportPatch,
  sectionWithRoomBlocks,
  simulatorBlock,
  withSourcesBlock,
} from './composerBlocks';
import { useComposerLeaveGuard, useComposerSave } from './composerHooks';
import { ComposerWriteTab, ROUTE_PANEL_KEY } from './ComposerWriteTab';
import { SimulatorStackPicker } from './SimulatorUnitView';
import type { Article } from './types';
import { useViewerFlag, type LeaveGuard } from './viewerHooks';

registerArticleBlocks();

export interface ArticleComposerProps {
  initialSlug?: string | null;
  initialArticle?: Article | null;
  privateWorkspace?: boolean;
  onClose?: () => void;
  /** Resolve once the save reaches the server, so leaving the page cannot cut it off. */
  onSaved?: (article: Article) => void | Promise<unknown>;
  onDeleted?: (slug: string) => void | Promise<unknown>;
  onLeaveGuardChange?: ((guard: LeaveGuard | null) => void) | undefined;
}

export function ArticleComposer({
  initialSlug,
  initialArticle,
  privateWorkspace = false,
  onClose,
  onSaved,
  onDeleted,
  onLeaveGuardChange,
}: ArticleComposerProps) {
  const initialDraft = useMemo(() => {
    if (privateWorkspace) return initialArticle ?? createStarterArticleDraft();
    if (initialSlug) {
      const custom = getCustomArticle(initialSlug);
      if (custom) return custom;
    }
    return createStarterArticleDraft();
  }, [initialSlug, initialArticle, privateWorkspace]);

  // The shelf article whose bundled body the composer is waiting for.
  const [loadingSlug, setLoadingSlug] = useState<string | null>(() =>
    !privateWorkspace && initialSlug && !getCustomArticle(initialSlug) ? initialSlug : null,
  );
  const [tab, setTab] = useState<ComposerTab>('write');
  const [slugTouched, setSlugTouched] = useState(Boolean(initialSlug));
  // The whole article body — prose, rooms, callouts and sources — is one block document (editorJson).
  const [fields, setFields] = useState<ComposerFields>(() => fieldsFromArticle(initialDraft));
  const setField = useCallback(
    <K extends keyof ComposerFields>(key: K, value: ComposerFields[K]) =>
      setFields((current) => (current[key] === value ? current : { ...current, [key]: value })),
    [],
  );
  const { slug, coverSrc, editorJson } = fields;
  const [coverPending, setCoverPending] = useState(false);
  const [simulatorStackOpen, setSimulatorStackOpen] = useState(false);
  const [showRoute, setShowRoute] = useViewerFlag(ROUTE_PANEL_KEY, true);
  // A title with no letters to slug takes this composer's own slug, never one shared by every such draft.
  const [fallbackSlug] = useState(() => `article-${Math.random().toString(36).slice(2, 8)}`);

  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    composerSnapshot(fieldsFromArticle(initialDraft)),
  );
  const [savedOnce, setSavedOnce] = useState<boolean>(() =>
    Boolean(initialSlug && (!privateWorkspace || initialArticle?.slug === initialSlug)),
  );
  const prevSlugRef = useRef(initialSlug);
  // The slug this composer opened or last saved: saving it again is an edit;
  // any other slug is a new article.
  const ownedSlugRef = useRef<string | null>(initialSlug ?? null);

  const doc = useMemo(() => editorJsonToDoc(editorJson), [editorJson]);
  const editorBlocks = useMemo(() => blocksFromJson(editorJson), [editorJson]);
  const compiled = useMemo(() => docToArticleBlocks(doc), [doc]);
  const extractedScenes = useMemo(() => [...compiled.scenes.values()], [compiled]);
  const readingMinutes = useMemo(() => estimateReadingMinutes(doc), [doc]);
  const hasSources = useMemo(
    () => doc.blocks.some((block) => block.type === ARTICLE_BLOCK.SOURCES),
    [doc],
  );

  const compiledArticle: Article = useMemo(
    () =>
      compileComposerArticle(fields, {
        doc,
        scenes: extractedScenes,
        readingMinutes,
        fallbackSlug,
        today: new Date().toISOString().slice(0, 10),
      }),
    [fields, doc, extractedScenes, readingMinutes, fallbackSlug],
  );

  const deferredArticle = useDeferredValue(compiledArticle);
  const contractReport = useMemo(() => evaluateArticleContract(deferredArticle), [deferredArticle]);

  const saving = useComposerSave({
    privateWorkspace,
    article: compiledArticle,
    ownedSlugRef,
    coverPending,
    onSaved,
    onDeleted,
    onStored: (savedSlug) => {
      setField('slug', savedSlug);
      setSlugTouched(true);
    },
    markSaved: (savedSlug) => {
      setSavedSnapshot(composerSnapshot({ ...fields, slug: savedSlug }));
      setSavedOnce(true);
    },
    onServerCopy: (server) => applyLoadedArticle(server),
  });

  const editSnapshot = useMemo(() => composerSnapshot(fields), [fields]);
  const pendingPrivateSave = privateWorkspace && saving.savePending;
  const articleDirty =
    coverPending ||
    pendingPrivateSave ||
    (privateWorkspace && !savedOnce) ||
    editSnapshot !== savedSnapshot;
  const confirmLeaveArticle = useComposerLeaveGuard(
    articleDirty,
    pendingPrivateSave,
    onLeaveGuardChange,
  );
  const articleDirtyRef = useRef(articleDirty);
  articleDirtyRef.current = articleDirty;

  const { report } = saving;
  useEffect(() => {
    const startFresh = () => {
      applyLoadedArticle(createStarterArticleDraft(), false);
      setSlugTouched(false);
    };
    const prevSlug = prevSlugRef.current;
    // A host that follows the article this composer just saved (a new article,
    // or one moved to a new slug) hands back the slug it already holds. The
    // stored copy is the normalized one (trimmed, filler for empty fields), so
    // re-seeding from it would rewrite what the writer typed and leave the
    // composer looking unsaved.
    const followsOwnSave =
      !privateWorkspace &&
      Boolean(initialSlug) &&
      prevSlug !== initialSlug &&
      initialSlug === ownedSlugRef.current;
    prevSlugRef.current = initialSlug;
    ownedSlugRef.current = initialSlug ?? null;
    if (followsOwnSave) {
      setLoadingSlug(null);
      return;
    }
    if (!initialSlug) {
      if (prevSlug) startFresh();
      setLoadingSlug(null);
      return;
    }
    if (privateWorkspace) {
      // The host hands over a new object whenever its list reloads. The same
      // article re-seeds the composer only when nothing here is unsaved.
      if (initialArticle && (prevSlug !== initialSlug || !articleDirtyRef.current)) {
        applyLoadedArticle(initialArticle, initialArticle.slug === initialSlug);
      }
      setLoadingSlug(null);
      return;
    }
    const local = localArticle(initialSlug);
    if (local) {
      applyLoadedArticle(local, true);
      setLoadingSlug(null);
      return;
    }
    setLoadingSlug(initialSlug);
  }, [initialSlug, initialArticle, privateWorkspace]);

  const bundled = useAccountQuery(loadingSlug ? bundledArticleQuery(loadingSlug) : null);
  useEffect(() => {
    if (!loadingSlug || bundled.isPending) return;
    if (bundled.data) {
      applyLoadedArticle(bundled.data, true);
    } else {
      // The starter shown in place of an article that did not load is a new draft:
      // saving it must not move, overwrite or unpublish the article it stands in for,
      // nor carry over the fields of an article this composer showed before.
      ownedSlugRef.current = null;
      applyLoadedArticle(createStarterArticleDraft(), false);
      setSlugTouched(false);
      report(
        `Could not load /${loadingSlug}. This is a new draft; saving it leaves /${loadingSlug} as it is.`,
        true,
      );
    }
    setLoadingSlug(null);
  }, [loadingSlug, bundled.isPending, bundled.data, report]);

  function applyLoadedArticle(loaded: Article, stored = true) {
    const next = fieldsFromArticle(loaded);
    setFields(next);
    setSlugTouched(true);
    setSavedSnapshot(composerSnapshot(next));
    setSavedOnce(stored);
  }

  // Only the article this composer opened or saved can be deleted from it: a new
  // draft whose slug matches a stored article must never offer to delete that one.
  const ownedSlug = ownedSlugRef.current;
  const isCustomSaved = privateWorkspace
    ? Boolean(initialSlug && initialArticle?.slug === compiledArticle.slug)
    : Boolean(ownedSlug && getCustomArticle(ownedSlug));

  const appendBlocks = (blocks: readonly Block[]) =>
    setField('editorJson', appendEditorBlocks(editorJson, blocks));
  const handleInsertSectionWithRoom = () => appendBlocks(sectionWithRoomBlocks(extractedScenes));
  const handleAddSources = () => setField('editorJson', withSourcesBlock(editorJson));

  const handleImportMarkdown = async (markdown: string): Promise<boolean> => {
    const editing = ownedSlugRef.current !== null;
    if (
      (editing || editSnapshot !== savedSnapshot) &&
      !(await requestConfirm({
        title: 'Replace article with Markdown?',
        body: 'Replace this article with the imported Markdown? The prose, callouts and sources are replaced; the rooms stay.',
        confirmLabel: 'Replace article',
        tone: 'danger',
      }))
    ) {
      return false;
    }
    const { patch, slugFromFile, keptSlug } = markdownImportPatch(importArticleMarkdown(markdown), {
      editing,
      slug,
      slugTouched,
      fallbackSlug,
      editorJson,
    });
    if (slugFromFile) setSlugTouched(true);
    setFields((current) => ({ ...current, ...patch }));
    setTab('write');
    report(
      keptSlug
        ? `Imported Markdown into the block editor. The slug stays /${slug}; change it in the details to move the article.`
        : 'Imported Markdown into the block editor.',
      false,
    );
    return true;
  };

  const [activeTemplateId, setActiveTemplateId] = useState<ArticleEditorialTemplate['id'] | null>(
    null,
  );

  const handleApplyEditorialTemplate = async (templateId: ArticleEditorialTemplate['id']) => {
    const starterTitles = new Set([
      'Untitled Studio Article',
      'Untitled Deep-Dive Mechanism',
      'Untitled Algorithm Walkthrough',
      'Untitled Research & Mental Model',
    ]);
    const hasCustomEdits =
      editSnapshot !== savedSnapshot && (slugTouched || !starterTitles.has(fields.title.trim()));
    if (
      hasCustomEdits &&
      !(await requestConfirm({
        title: 'Replace current draft?',
        body: 'Replace current draft with this starter editorial template?',
        confirmLabel: 'Replace draft',
      }))
    ) {
      return;
    }
    const nextFields = fieldsFromArticle(createEditorialTemplateArticle(templateId));
    setFields(nextFields);
    setSlugTouched(false);
    setActiveTemplateId(templateId);
    setTab('write');
  };

  const handleClose = async () => {
    if (articleDirty && !(await confirmLeaveArticle())) return;
    if (onClose) {
      onClose();
      return;
    }
    replaceAppUrl(articlesRoot());
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (loadingSlug !== null) {
    return (
      <div className="article-studio article-studio--composer p-8">
        <p role="status" className="text-sm text-ink2">
          Loading article into Block Editor…
        </p>
      </div>
    );
  }

  return (
    <div className="article-studio article-studio--composer p-3 sm:p-5 md:p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <ComposerToolbar
          draftState={
            saving.savePending
              ? 'Saving'
              : saving.conflict
                ? 'Review conflict'
                : coverPending
                  ? 'Cover pending'
                  : saving.banner?.error
                    ? 'Check save status'
                    : !savedOnce
                      ? 'New draft'
                      : articleDirty
                        ? 'Unsaved changes'
                        : 'No pending edits'
          }
          readingMinutes={readingMinutes}
          sceneCount={extractedScenes.length}
          heading={
            initialSlug && ownedSlug !== null
              ? `Editing: ${compiledArticle.title}`
              : 'Create New Article'
          }
          tab={tab}
          onTabChange={setTab}
          onClose={() => void handleClose()}
          onSave={() => void saving.save()}
          saving={saving.savePending}
          saveDisabled={coverPending || saving.savePending}
          readerHref={privateWorkspace ? null : articleHref(compiledArticle.slug)}
          readerBusy={coverPending || saving.openingReader}
          onOpenReader={saving.openInReader}
          onDelete={isCustomSaved ? () => void saving.remove() : null}
          deleting={saving.deleting}
        />

        {!initialSlug && ownedSlug === null ? (
          <div
            role="group"
            aria-label="Starter editorial templates"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel px-3.5 py-2.5"
          >
            <span className="mr-1 text-xs font-semibold text-ink2">Starter template:</span>
            {ARTICLE_EDITORIAL_TEMPLATES.map((template) => (
              <button
                tabIndex={0}
                key={template.id}
                type="button"
                aria-pressed={activeTemplateId === template.id}
                title={template.summary}
                onClick={() => void handleApplyEditorialTemplate(template.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeTemplateId === template.id
                    ? 'border-accent bg-accentbg text-accent'
                    : 'border-edge bg-panel2 text-ink2 hover:border-accent/50 hover:text-ink'
                }`}
              >
                {template.label}
              </button>
            ))}
          </div>
        ) : null}

        {saving.banner ? (
          <ComposerSaveBanner
            message={saving.banner.message}
            error={saving.banner.error}
            conflict={saving.conflict}
            pending={saving.savePending}
            onKeepMine={() => void saving.keepMine()}
            onUseServer={() => void saving.takeServer()}
            onDismiss={saving.dismiss}
          />
        ) : null}

        <ArticleContractBanner report={contractReport} />

        {!privateWorkspace ? (
          <ArticleBoundary what="the cover upload" resetKeys={[compiledArticle.slug]}>
            <ArticleCoverUpload
              slug={compiledArticle.slug}
              coverSrc={coverSrc}
              onCoverSrcChange={(next) => setField('coverSrc', next)}
              onPendingChange={setCoverPending}
            />
          </ArticleBoundary>
        ) : null}

        {/* The draft lives above these panels: a crash in one keeps every field and Save. */}
        {tab === 'write' ? (
          <ArticleBoundary what="the block editor">
            <ComposerWriteTab
              fields={fields}
              setFields={setFields}
              slugTouched={slugTouched}
              onSlugTyped={() => setSlugTouched(true)}
              fallbackSlug={fallbackSlug}
              readingMinutes={readingMinutes}
              scenes={extractedScenes}
              blocks={editorBlocks}
              hasSources={hasSources}
              showRoute={showRoute}
              onShowRouteChange={setShowRoute}
              onOpenStack={() => setSimulatorStackOpen(true)}
              onAddSection={handleInsertSectionWithRoom}
              onInsertCallout={(preset) => appendBlocks([calloutBlock(preset)])}
              onAddSources={handleAddSources}
            />
          </ArticleBoundary>
        ) : null}

        {tab === 'preview' ? (
          <div
            {...composerPanelProps('preview')}
            className="overflow-hidden rounded-2xl border border-edge"
          >
            <ArticleBoundary what="the reader preview" resetKeys={[compiledArticle]}>
              <Reader summary={compiledArticle} initialArticle={compiledArticle} />
            </ArticleBoundary>
          </div>
        ) : null}

        {tab === 'export' ? (
          <div {...composerPanelProps('export')}>
            <ArticleBoundary what="the Markdown and JSON export" resetKeys={[compiledArticle]}>
              <ArticleExportImportPanel
                article={compiledArticle}
                onImportMarkdown={handleImportMarkdown}
              />
            </ArticleBoundary>
          </div>
        ) : null}
        {simulatorStackOpen ? (
          <SimulatorStackPicker
            onSelect={(simulatorId) => appendBlocks([simulatorBlock(simulatorId)])}
            onClose={() => setSimulatorStackOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

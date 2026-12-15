import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { fetchMailPreview, fetchMailRegistry, type MailRegistrySnapshot } from './templatesApi';
import {
  buildTemplateRows,
  EMPTY_TEMPLATE_FILTER,
  filterTemplateRows,
  groupTemplateRows,
  isFilterActive,
  sortTemplateRows,
  templateAudiences,
  templateCategories,
  templateWarnings,
  type TemplateFilter,
  type TemplateRow,
  type TemplateSort,
} from './templateRows';

export type PreviewWidth = 'desktop' | 'mobile';

/** One rendered preview, kept per row so re-selecting is instant. */
type PreviewState = { html: string; error: string; loading: boolean };

const EMPTY_PREVIEW: PreviewState = { html: '', error: '', loading: false };

/** Cache key for one row's render against one catalog generation. */
function previewSlot(generation: number, rowKey: string): string {
  return `${generation}:${rowKey}`;
}

export type TemplatesModel = ReturnType<typeof useTemplatesModel>;

export function useTemplatesModel() {
  const [snapshot, setSnapshot] = useState<MailRegistrySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<TemplateFilter>(EMPTY_TEMPLATE_FILTER);
  const [sort, setSort] = useState<TemplateSort>('kind');
  const [selectedKey, setSelectedKey] = useState('');
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>('desktop');
  const [previews, setPreviews] = useState<Record<string, PreviewState>>({});

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /**
   * Which catalog the cached previews belong to.
   *
   * A reload can pick up a deploy whose template bodies changed, so the cached
   * renders become claims about the previous build. Clearing the cache is not
   * enough on its own: a preview already in flight when the reload lands would
   * write its pre-reload HTML straight back into the cleared slot, and because
   * the slot is then populated the fetch-once effect never corrects it — the
   * operator ends up reading the old deploy's copy with nothing to say so.
   *
   * Slots are keyed by generation instead, so a request started against catalog
   * N can only ever write to `N:<row>`, which nothing reads once the generation
   * has moved on.
   */
  const [generation, setGeneration] = useState(0);

  // A sequencer here, and deliberately none on the preview: this reload owns
  // one shared snapshot, so a superseded response really must be dropped.
  // Previews own a slot each and have no such race.
  const registryRequest = useLatestRequest();

  const reload = useCallback(async () => {
    const id = registryRequest.begin();
    setLoading(true);
    setLoadError('');
    const res = await fetchMailRegistry();
    if (!alive.current || !registryRequest.isLatest(id)) return;
    if (res.ok) {
      setSnapshot(res.data);
      setGeneration((current) => current + 1);
      setPreviews({});
    } else {
      // The previous snapshot is kept. Refresh is always enabled, so a blip on
      // a manual refresh would otherwise trade a working registry for an empty
      // one — the operator loses the list they were reading as a punishment for
      // asking whether it was current. The error is surfaced alongside it, and
      // the delivery panel's Retry is right there.
      setLoadError(res.error);
    }
    setLoading(false);
  }, [registryRequest]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const rows = useMemo(() => buildTemplateRows(snapshot), [snapshot]);
  const visible = useMemo(
    () => sortTemplateRows(filterTemplateRows(rows, filter), sort),
    [rows, filter, sort],
  );
  const groups = useMemo(() => groupTemplateRows(visible, sort), [visible, sort]);
  const categories = useMemo(() => templateCategories(rows), [rows]);
  const audiences = useMemo(() => templateAudiences(rows), [rows]);
  const warnings = useMemo(
    () => templateWarnings(rows, snapshot?.delivery ?? null),
    [rows, snapshot],
  );

  // Falls back to the unfiltered rows so that filtering down to nothing does
  // not blank the preview and details panels of the row already being read.
  const selected = useMemo(
    () =>
      visible.find((row) => row.key === selectedKey) ?? rows.find((row) => row.key === selectedKey),
    [visible, rows, selectedKey],
  );

  // Selecting the first visible row is what makes the preview panel useful on
  // arrival instead of an empty box asking to be clicked.
  //
  // Gated on `loading`, because the in-app groups are compiled into this build
  // and so are already in `rows` on the very first render. Without the gate the
  // selection latched onto whichever in-app group sorted first and stayed
  // there — landing every operator on the one kind of row that has no preview.
  //
  // It also re-selects when `selected` resolves to nothing: a key can outlive
  // its row when a reload returns a catalog that no longer carries it, and
  // gating on `selectedKey` alone left every panel permanently blank.
  useEffect(() => {
    if (loading || visible.length === 0) return;
    if (selectedKey && selected) return;
    setSelectedKey(visible[0]!.key);
  }, [loading, selectedKey, selected, visible]);

  /**
   * Renders one row's preview into its own cache slot.
   *
   * No request sequencer, deliberately. A sequencer answers "is this still the
   * request the user is waiting for?", and the earlier one answered it by
   * returning early *after* setting `loading: true` — which stranded that row
   * on a spinner forever, while the fetch-once check below then refused to
   * retry it. The slot key does the same job without that failure mode: a
   * response can only ever land in the `<generation>:<row>` slot it was started
   * for, so it cannot overwrite another row and cannot outlive its catalog.
   */
  const loadPreview = useCallback(
    async (row: TemplateRow) => {
      if (!row.previewable) return;
      const slot = previewSlot(generation, row.key);
      setPreviews((current) => ({
        ...current,
        [slot]: { ...(current[slot] ?? EMPTY_PREVIEW), loading: true, error: '' },
      }));
      const res = await fetchMailPreview(row.kind === 'message' ? 'message' : 'template', row.id);
      if (!alive.current) return;
      setPreviews((current) => ({
        ...current,
        [slot]: res.ok
          ? { html: res.data.html, error: '', loading: false }
          : { html: '', error: res.error, loading: false },
      }));
    },
    [generation],
  );

  // Fetch a preview the first time a previewable row is selected, and never
  // again — the render is deterministic sample data, not live state.
  useEffect(() => {
    if (!selected?.previewable) return;
    if (previews[previewSlot(generation, selected.key)]) return;
    void loadPreview(selected);
  }, [selected, previews, generation, loadPreview]);

  const preview = selected
    ? (previews[previewSlot(generation, selected.key)] ?? EMPTY_PREVIEW)
    : EMPTY_PREVIEW;

  const clearFilters = useCallback(() => setFilter(EMPTY_TEMPLATE_FILTER), []);

  const patchFilter = useCallback((patch: Partial<TemplateFilter>) => {
    setFilter((current) => ({ ...current, ...patch }));
  }, []);

  return {
    loading,
    loadError,
    reload,
    /** Whether the email half of the registry ever loaded on this session. */
    mailRegistryLoaded: snapshot !== null,
    delivery: snapshot?.delivery ?? null,
    rows,
    visible,
    groups,
    categories,
    audiences,
    warnings,
    filter,
    patchFilter,
    clearFilters,
    filterActive: isFilterActive(filter),
    sort,
    setSort,
    selected,
    selectedKey,
    setSelectedKey,
    preview,
    reloadPreview: loadPreview,
    previewWidth,
    setPreviewWidth,
  };
}

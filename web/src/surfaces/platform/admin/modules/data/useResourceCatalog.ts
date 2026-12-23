import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@admin/shell/ToastProvider';
import { fetchResourceCatalog, type ResourceMeta } from './resourceApi';

export function useResourceCatalog({
  fixedResource,
  onDeepLinkOpen,
}: {
  fixedResource: string | undefined;
  onDeepLinkOpen: (resource: string, id: string) => void;
}) {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<ResourceMeta[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [selected, setSelected] = useState<string>(fixedResource ?? '');

  const catalogNames = useMemo(() => new Set(catalog.map((m) => m.name)), [catalog]);
  const meta = useMemo(() => catalog.find((m) => m.name === selected), [catalog, selected]);

  // Load the resource catalog. Held in a callback rather than inlined in the
  // effect so both error branches can offer a retry — nothing else in the module
  // re-fires it, and without it a blipped /api/admin/resources needs a browser
  // reload.
  const catalogAliveRef = useRef(true);
  useEffect(() => {
    catalogAliveRef.current = true;
    return () => {
      catalogAliveRef.current = false;
    };
  }, []);

  // A pending `?resource=` link picks the first table to show; defaulting to the
  // catalog's first entry would list that table before the link switches away from it.
  const linkedResourceRef = useRef<string | null>(null);
  linkedResourceRef.current = fixedResource ? null : searchParams.get('resource');

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const list = await fetchResourceCatalog();
      if (!catalogAliveRef.current) return;
      const linked = linkedResourceRef.current;
      const initial = list.find((m) => m.name === linked)?.name ?? list[0]?.name ?? '';
      setCatalog(list);
      setCatalogError('');
      setSelected((cur) => cur || fixedResource || initial);
    } catch (e) {
      if (!catalogAliveRef.current) return;
      setCatalogError(e instanceof Error ? e.message : 'Failed to load resources');
    } finally {
      if (catalogAliveRef.current) setCatalogLoading(false);
    }
  }, [fixedResource]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Honor ?resource=&open= deep links (from the command palette / drill-through).
  useEffect(() => {
    if (fixedResource) return;
    const res = searchParams.get('resource');
    const openId = searchParams.get('open');
    if (!res) return;
    // Resolve the link against the catalog: a table that is not there would
    // leave the panel on "Select a table." with an id still armed.
    if (catalog.length === 0) return;
    if (!catalogNames.has(res)) {
      toast(`Unknown table “${res}”`, 'bad');
      setSearchParams({}, { replace: true });
      return;
    }
    setSelected(res);
    if (openId) onDeepLinkOpen(res, openId);
    setSearchParams({}, { replace: true });
  }, [
    catalog.length,
    catalogNames,
    fixedResource,
    onDeepLinkOpen,
    searchParams,
    setSearchParams,
    toast,
  ]);

  return {
    catalog,
    catalogError,
    catalogLoading,
    catalogNames,
    meta,
    selected,
    setSelected,
    loadCatalog,
  };
}

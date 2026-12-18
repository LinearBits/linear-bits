import { useEffect, useId, useRef } from 'react';
import { Copy, FileText } from 'lucide-react';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { READABLE_DATE_TIME, formatDateTime } from '@admin/lib/format';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';

interface UsePageDetailSidebarArgs {
  draft: PageRecord | null;
  pages: PageRecord[];
  isHeroPage: boolean;
  isDirty: boolean;
  blockCount: number;
}

export function usePageDetailSidebar({
  draft,
  pages,
  isHeroPage,
  isDirty,
  blockCount,
}: UsePageDetailSidebarArgs) {
  const { toast } = useToast();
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
              { label: 'Blocks in editor', value: blockCount.toLocaleString() },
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
            void copyText(record.id).then((ok) =>
              toast(ok ? 'Page id copied' : 'Could not copy the page id', ok ? 'good' : 'bad'),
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

  return {
    hasDetailHost: Boolean(detailHost),
    detailOpen,
    openPageDetails,
  };
}

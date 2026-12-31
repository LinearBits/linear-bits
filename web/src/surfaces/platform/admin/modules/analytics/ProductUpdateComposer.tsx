import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlusIcon,
  LayoutTemplateIcon,
  MegaphoneIcon,
  MailCheckIcon,
  SendIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { isPlatformOwner } from '@linearbits/shared/permissions';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useAuth } from '@admin/shell/adminAuth';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import {
  btnCls,
  ErrorRetry,
  inputCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { AdminDisclosure, InfoButton } from '@admin/shell/InfoPopover';
import { StatCard } from '@admin/shell/StatCard';
import { ProductUpdateStarterEditor } from './ProductUpdateStarterEditor';
import {
  fillProductUpdate,
  productUpdateAsks,
  productUpdateBlanks,
  productUpdateContext,
  productUpdateTemplate,
  type ProductUpdateText,
} from './productUpdateFill';
import type { ProductUpdateDialogStart } from './ProductUpdateTemplateDialog';
import {
  PRODUCT_UPDATE_LIBRARY,
  PRODUCT_UPDATE_STARTERS,
  type ProductUpdateStarter,
} from './productUpdateTemplates';

const ProductUpdateTemplateDialog = lazy(() =>
  import('./ProductUpdateTemplateDialog').then((module) => ({
    default: module.ProductUpdateTemplateDialog,
  })),
);

const SUBJECT_MAX_BYTES = 240;
const BODY_MAX_BYTES = 8000;

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

type Campaign = {
  id: string;
  subject: string;
  body: string;
  status: string;
  recipients: number;
  delivered: number;
  createdAt: string;
  lastError?: string;
};
type CampaignView = {
  eligibleRecipients: number;
  deliveryAvailable: boolean;
  campaigns: Campaign[];
};

const CAMPAIGN_COLUMNS: readonly AdminColumn<Campaign>[] = [
  {
    id: 'subject',
    header: 'Subject',
    cell: (campaign) => <span className="font-medium text-ink">{campaign.subject}</span>,
    sortValue: (campaign) => campaign.subject,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (campaign) => <span className={consoleChrome.badge}>{campaign.status}</span>,
    sortValue: (campaign) => campaign.status,
  },
  {
    id: 'recipients',
    header: 'Queued',
    align: 'right',
    cell: (campaign) => campaign.recipients.toLocaleString(),
    sortValue: (campaign) => campaign.recipients,
  },
  {
    id: 'delivered',
    header: 'Delivered',
    align: 'right',
    cell: (campaign) => campaign.delivered.toLocaleString(),
    sortValue: (campaign) => campaign.delivered,
  },
  {
    id: 'created',
    header: 'Created',
    cell: (campaign) => formatDateTime(campaign.createdAt, { dateStyle: 'medium' }),
    sortValue: (campaign) => campaign.createdAt,
  },
];

function CampaignDetail({ campaign }: { campaign: Campaign }) {
  return (
    <>
      <AdminDetailSection title="Message">
        <div className="rounded-lg border border-edge bg-panel2 p-3 text-xs text-ink">
          <strong>{campaign.subject}</strong>
          <p className="mt-2 whitespace-pre-wrap">{campaign.body}</p>
        </div>
      </AdminDetailSection>
      <AdminDetailSection
        title="Delivery"
        fields={[
          { label: 'Status', value: campaign.status },
          { label: 'Recipients queued', value: campaign.recipients.toLocaleString() },
          { label: 'Delivered', value: campaign.delivered.toLocaleString() },
          {
            label: 'Delivery rate',
            value:
              campaign.recipients > 0
                ? `${Math.round((campaign.delivered / campaign.recipients) * 100)}%`
                : null,
          },
          { label: 'Created', value: formatDateTime(campaign.createdAt, READABLE_DATE_TIME) },
          {
            label: 'Campaign id',
            value: <code className="break-all font-mono text-[11px]">{campaign.id}</code>,
            wide: true,
          },
          ...(campaign.lastError
            ? [
                {
                  label: 'Last error',
                  value: <span className="text-bad">{campaign.lastError}</span>,
                  wide: true,
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

/** `reload` is the workbench's Refresh count: the list re-reads, the draft stays. */
export function ProductUpdateComposer({ reload = 0 }: { reload?: number }) {
  const { profile } = useAuth();
  const owner = isPlatformOwner(profile);
  const [view, setView] = useState<CampaignView | null>(null);
  const [starters, setStarters] =
    useState<readonly ProductUpdateStarter[]>(PRODUCT_UPDATE_STARTERS);
  const [library, setLibrary] = useState<readonly ProductUpdateStarter[]>(PRODUCT_UPDATE_LIBRARY);
  const [appUrl, setAppUrl] = useState(publicAppUrl);
  const [dialog, setDialog] = useState<ProductUpdateDialogStart | null>(null);
  const [replaced, setReplaced] = useState<ProductUpdateText | null>(null);
  /** What the last template put in, to tell it from words someone wrote. */
  const lastPut = useRef<ProductUpdateText | null>(null);
  const allStarters = useMemo(() => [...starters, ...library], [starters, library]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [pending, setPending] = useState<{ id: string; subject: string; body: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const pendingRef = useRef<{ id: string; subject: string; body: string } | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');

  const putText = (text: ProductUpdateText) => {
    const untouched = lastPut.current?.subject === subject && lastPut.current.body === body;
    if (!replaced || !untouched) {
      setReplaced(subject.trim() || body.trim() ? { subject, body } : null);
    }
    lastPut.current = text;
    setSubject(text.subject);
    setBody(text.body);
    setReviewed(false);
    setError('');
    setNotice('');
    setDialog(null);
  };

  const applyStarter = (starter: ProductUpdateStarter) => {
    if (pending) return;
    const template = productUpdateTemplate(starter);
    if (productUpdateAsks(template)) setDialog({ kind: 'fill', starter });
    else putText(fillProductUpdate(template, productUpdateContext(appUrl)));
  };

  const refreshStarters = async () => {
    const result = await platformFetchStatus<{
      appUrl?: string;
      starters?: ProductUpdateStarter[];
      library?: ProductUpdateStarter[];
    }>('/api/admin/engagement/product-updates/starters');
    if (!result.ok || !Array.isArray(result.data?.starters)) return;
    const { starters: stored, library: ready } = result.data;
    if (typeof result.data.appUrl === 'string') setAppUrl(result.data.appUrl);
    if (stored.length > 0) setStarters(stored);
    const ids = new Set(stored.map((starter) => starter.id));
    // A server from before the library existed sends none, so the bundled one stands in.
    setLibrary((ready ?? PRODUCT_UPDATE_LIBRARY).filter((starter) => !ids.has(starter.id)));
  };

  const refresh = async () => {
    setLoadError('');
    const result = await platformFetchStatus<CampaignView>('/api/admin/engagement/product-updates');
    if (result.ok) setView(result.data);
    else setLoadError(result.error);
  };
  useEffect(() => {
    if (!owner) return;
    void refresh();
    void refreshStarters();
  }, [owner, reload]);
  useUnsavedChangesWarning(Boolean(subject.trim() || body.trim() || pending));
  if (!owner) return null;

  // The server's limits are UTF-8 bytes; `maxLength` counts characters, so
  // accented or emoji-heavy copy could pass here and be refused there.
  const overLimit =
    utf8Length(subject.trim()) > SUBJECT_MAX_BYTES || utf8Length(body.trim()) > BODY_MAX_BYTES;
  const blanks = pending ? [] : productUpdateBlanks({ subject, body });

  const queue = async () => {
    if (
      submittingRef.current ||
      !view?.deliveryAvailable ||
      busy ||
      !reviewed ||
      overLimit ||
      blanks.length > 0 ||
      subject.trim().length === 0 ||
      body.trim().length < 10
    )
      return;
    const campaign = pendingRef.current ??
      pending ?? {
        id: crypto.randomUUID(),
        subject: subject.trim(),
        body: body.trim(),
      };
    submittingRef.current = true;
    pendingRef.current = campaign;
    setPending(campaign);
    setBusy(true);
    setError('');
    setNotice('');
    let result;
    try {
      result = await platformFetchStatus<Campaign>('/api/admin/engagement/product-updates', {
        method: 'POST',
        body: JSON.stringify(campaign),
      });
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
    if (!result.ok) {
      // A 4xx (other than timeout/rate limit) means nothing was stored, so the
      // campaign is released for editing. Holding it re-sent the same rejected
      // body forever with the fields locked.
      const rejected =
        result.status >= 400 &&
        result.status < 500 &&
        result.status !== 408 &&
        result.status !== 429;
      if (rejected) {
        pendingRef.current = null;
        setPending(null);
        setError(result.error);
      } else {
        setError(result.error + ' Retry will use the same campaign ID.');
      }
      return;
    }
    pendingRef.current = null;
    setPending(null);
    setSubject('');
    setBody('');
    setReplaced(null);
    setReviewed(false);
    setNotice('Campaign queued. Delivery follows each recipient’s current preference.');
    void refresh();
  };

  const totals = (view?.campaigns ?? []).reduce(
    (sum, campaign) => ({
      recipients: sum.recipients + campaign.recipients,
      delivered: sum.delivered + campaign.delivered,
    }),
    { recipients: 0, delivered: 0 },
  );

  return (
    <section className="space-y-3 rounded-xl border border-edge bg-panel p-4">
      <div className="flex flex-wrap items-center gap-1">
        <MegaphoneIcon className="h-4 w-4 text-accent" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-ink">Product update email</h2>
        <InfoButton
          label="About product update email"
          icon={MegaphoneIcon}
          info={{
            title: 'Product update email',
            summary:
              'A plain-text announcement to verified accounts that opted into product updates. Owner only.',
            points: [
              'Write a subject and message, read the preview, confirm you reviewed it, then queue it.',
              'A retry after a timeout reuses the same campaign id, so nobody receives it twice.',
              'Open a recent campaign for its message, delivery and last error.',
            ],
            note: 'Every message includes an unsubscribe link, and the notification outbox checks each recipient’s preference again before delivery.',
          }}
        />
      </div>
      {loadError ? (
        <ErrorRetry layout="banner" message={loadError} onRetry={() => void refresh()} />
      ) : null}
      {view ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <StatCard
            label="Eligible recipients"
            value={view.eligibleRecipients.toLocaleString()}
            sub="Verified and opted in right now"
            icon={UsersIcon}
          />
          <StatCard
            label="Recent campaigns"
            value={view.campaigns.length.toLocaleString()}
            sub={`${totals.recipients.toLocaleString()} recipients queued`}
            icon={SendIcon}
            tone="info"
            bars={view.campaigns.map((campaign) => campaign.recipients).reverse()}
          />
          <StatCard
            label="Delivered"
            value={totals.delivered.toLocaleString()}
            sub={view.deliveryAvailable ? 'Delivery available' : 'Delivery unavailable'}
            icon={MailCheckIcon}
            tone={view.deliveryAvailable ? 'good' : 'warn'}
            ring={{ value: totals.delivered, max: totals.recipients, label: 'Delivered' }}
          />
        </div>
      ) : null}
      {view && !view.deliveryAvailable ? (
        <p role="note" className="text-xs text-warn">
          Delivery is unavailable on this environment, so a campaign cannot be queued.
        </p>
      ) : null}
      <AdminDisclosure summary="Write a product update" defaultOpen={Boolean(pending)}>
        <div className="grid gap-2">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink3">
              <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Start from a campaign template</span>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Campaign templates">
              {starters.map((starter) => (
                <button
                  tabIndex={0}
                  key={starter.id}
                  type="button"
                  disabled={Boolean(pending)}
                  onClick={() => applyStarter(starter)}
                  className={cn(
                    consoleChrome.ctrlTiny,
                    'border border-edge bg-panel2 text-ink2 transition hover:border-accent hover:text-ink disabled:opacity-50',
                  )}
                >
                  <span>{starter.label}</span>
                  <span className="ml-1 text-[10px] text-ink3">· {starter.badge}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                disabled={Boolean(pending)}
                aria-haspopup="dialog"
                onClick={() => setDialog({ kind: 'browse' })}
              >
                <LayoutTemplateIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {`Browse all ${allStarters.length} templates`}
              </button>
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                disabled={!subject.trim() && !body.trim()}
                aria-haspopup="dialog"
                onClick={() => setDialog({ kind: 'save', text: { subject, body } })}
              >
                <BookmarkPlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Save as my template
              </button>
            </div>
            <ProductUpdateStarterEditor
              starters={starters}
              library={library}
              appUrl={appUrl}
              onSaved={refreshStarters}
            />
          </div>
          {replaced && !pending ? (
            <p role="status" className="m-0 flex flex-wrap items-center gap-2 text-xs text-ink2">
              The template took the place of your draft.
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => {
                  setSubject(replaced.subject);
                  setBody(replaced.body);
                  setReplaced(null);
                  setReviewed(false);
                }}
              >
                Undo
              </button>
            </p>
          ) : null}
          <label className="text-[11px] font-semibold text-ink3">
            Subject
            <input
              value={subject}
              disabled={Boolean(pending)}
              maxLength={240}
              placeholder="New in LinearBits: code replay"
              onChange={(event) => {
                setSubject(event.target.value);
                setReviewed(false);
              }}
              className={cn(inputCls, 'mt-1 block')}
            />
          </label>
          <label className="text-[11px] font-semibold text-ink3">
            Message
            <textarea
              value={body}
              disabled={Boolean(pending)}
              maxLength={8000}
              rows={6}
              placeholder={'Hi there,\n\nYou can now play any solution back step by step.'}
              onChange={(event) => {
                setBody(event.target.value);
                setReviewed(false);
              }}
              className={cn(inputCls, 'mt-1 block')}
            />
          </label>
          {subject && body && (
            <div className="rounded-lg border border-edge bg-panel2 p-3 text-sm text-ink">
              <strong>{subject}</strong>
              <p className="mt-2 whitespace-pre-wrap">{body}</p>
              <p className="mt-2 text-xs text-ink3">
                An unsubscribe link is added for each recipient.
              </p>
            </div>
          )}
          {blanks.length > 0 ? (
            <p role="alert" className="m-0 text-xs text-warn">
              {`Fill in or remove before you queue it: ${blanks.join(', ')}.`}
            </p>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            I reviewed the message and recipient count.
          </label>
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, 'justify-self-start')}
            disabled={
              !view?.deliveryAvailable ||
              !reviewed ||
              busy ||
              overLimit ||
              blanks.length > 0 ||
              !subject.trim() ||
              body.trim().length < 10
            }
            onClick={() => void queue()}
          >
            <SendIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? 'Queueing…' : pending ? 'Retry queue request' : 'Queue product update'}
          </button>
        </div>
      </AdminDisclosure>
      {overLimit && !pending ? (
        <p role="alert" className="text-sm text-bad">
          The subject or message is too long once encoded — shorten it before queueing.
        </p>
      ) : null}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-good">
          {notice}
        </p>
      )}
      {view && view.campaigns.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-ink">Recent campaigns</h3>
          <div className="overflow-hidden rounded-lg border border-edge">
            <AdminTable
              label="Recent campaigns"
              rows={view.campaigns}
              rowKey={(campaign) => campaign.id}
              columns={CAMPAIGN_COLUMNS}
              minWidth="32rem"
              focusable={false}
              detail={{
                title: (campaign) => campaign.subject,
                subtitle: () => 'Product update campaign',
                icon: MegaphoneIcon,
                badges: (campaign) => (
                  <span className={consoleChrome.badge}>{campaign.status}</span>
                ),
                render: (campaign) => <CampaignDetail campaign={campaign} />,
              }}
            />
          </div>
        </div>
      )}
      {dialog ? (
        <Suspense fallback={null}>
          <ProductUpdateTemplateDialog
            start={dialog}
            starters={allStarters}
            appUrl={appUrl}
            onUse={putText}
            onClose={() => setDialog(null)}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

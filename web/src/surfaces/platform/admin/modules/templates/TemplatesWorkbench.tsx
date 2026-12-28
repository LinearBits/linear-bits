import { LayersIcon, Loader2Icon, RefreshCwIcon, SendIcon, ShieldCheckIcon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { consoleChrome } from '@admin/shell/console';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { countLabel } from '@/lib/utils/plural';
import { useTemplatesModel, type TemplatesModel } from './useTemplatesModel';
import { RegistryPanel } from './TemplateRegistryPanel';
import { DetailsPanel, PreviewPanel } from './TemplateWorkspacePanels';
import { DeliveryPanel, HealthPanel, RegistrySummary } from './TemplateStatusPanels';

/**
 * Every template the system uses, in one place.
 *
 * The registry is read-only on purpose. Email copy is compiled into the Go
 * binary and reviewed like code; an edit box here would either become a second
 * source of truth or let an admin session put arbitrary markup in a customer's
 * inbox. What the console adds instead is the thing that was genuinely missing:
 * seeing the mail — rendered, with sample data, by the mailer itself — without
 * reading Go.
 */

const TEMPLATES_SUBTITLE = 'Every email and in-app template, rendered by the system that ships it.';

const WORKSPACE_INFO: AdminInfo = {
  title: 'Template workspace',
  summary:
    'The selected template rendered by the mailer itself with sample data, and how it is built: subject, trigger, audience, source file and variables.',
  points: [
    'Switch the preview width to check the mobile layout.',
    'Send test to me mails the rendered sample, marked [Test], to your own inbox only.',
    'Jump between a message and the template it renders through.',
  ],
  note: 'Sending a test needs Templates manage and live outbound mail; one per 15 seconds, audited.',
};

const DELIVERY_INFO: AdminInfo = {
  title: 'Delivery',
  summary: 'How outbound mail is configured on the deploy that answered this request.',
  points: [
    'From is the sender address, Ops inbox receives contact-form and feedback mail.',
    'App URL builds every link in a mail; without it password resets are not sent.',
  ],
  note: 'Read from the API on each load; set RESEND_API_KEY or SMTP_HOST alongside SMTP_FROM to enable delivery.',
};

const HEALTH_INFO: AdminInfo = {
  title: 'Registry health',
  summary:
    'Facts about this registry worth an operator’s attention — missing delivery settings, and templates no message renders.',
  points: ['Click an entry for the full explanation and, for a template, a jump to it.'],
  note: 'Not a list of bugs: an unused template is expected when another service sends it.',
};

export function TemplatesWorkbench() {
  const model = useTemplatesModel();
  const selected = model.selected;
  // Only the first load blanks the page. A Refresh used to swap the whole
  // workspace for a spinner — the list, its scroll position and the open
  // preview all vanished for the length of the request.
  const firstLoad = model.loading && !model.mailRegistryLoaded;

  return (
    <div className="admin-templates-page admin-workbench-shell bg-bg">
      <ModuleHeader
        icon={LayersIcon}
        title="Templates"
        subtitle={TEMPLATES_SUBTITLE}
        meta={
          firstLoad ? null : (
            <span className={consoleChrome.badge}>{countLabel(model.rows.length, 'template')}</span>
          )
        }
        actions={
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => void model.reload()}
            title="Re-read the registry from the API"
          >
            {model.loading ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Refresh
          </button>
        }
      />
      <PageContainer
        size="large"
        className="admin-workbench-shell__body flex flex-col gap-3 p-3 sm:px-3"
      >
        {firstLoad ? (
          <div className="grid min-h-60 place-items-center rounded-xl border border-edge bg-panel p-3">
            <LoadingLine>Loading the template registry…</LoadingLine>
          </div>
        ) : (
          <>
            <RegistrySummary model={model} />
            <div className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
              <section
                role="region"
                aria-label="Registry"
                className="flex min-h-[36rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <RegistryPanel model={model} />
              </section>

              <section
                aria-labelledby="template-workspace-title"
                className="flex min-h-[36rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <div className="flex items-start justify-between gap-2 border-b border-edge px-3 py-2">
                  <div className="min-w-0">
                    <p className={consoleChrome.metaLabel}>Selected template</p>
                    <h2
                      id="template-workspace-title"
                      className="truncate text-sm font-semibold text-ink"
                    >
                      {selected?.name ?? 'Template workspace'}
                    </h2>
                  </div>
                  <InfoButton
                    label="About the template workspace"
                    align="end"
                    info={WORKSPACE_INFO}
                  />
                </div>
                <div className="grid min-h-0 flex-1 grid-rows-[minmax(22rem,1fr)_minmax(14rem,auto)]">
                  <section
                    role="region"
                    aria-label="Preview"
                    className="min-h-0 overflow-y-auto border-b border-edge p-3"
                  >
                    {/* The failure only replaces a preview that needs the mail API.
                        An in-app row, or a row from a snapshot kept through a failed
                        refresh, still has something true to show. */}
                    {model.loadError &&
                    (!selected || (selected.previewable && !model.mailRegistryLoaded)) ? (
                      <LoadFailure model={model} announce={false} />
                    ) : (
                      <PreviewPanel model={model} />
                    )}
                  </section>
                  <section
                    role="region"
                    aria-label="Details"
                    className="min-h-0 overflow-y-auto p-3"
                  >
                    <DetailsPanel model={model} />
                  </section>
                </div>
              </section>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <section
                role="region"
                aria-label="Delivery"
                className="min-w-0 rounded-xl border border-edge bg-panel p-3"
              >
                <PanelHeading icon={SendIcon} tone="accent" title="Delivery" info={DELIVERY_INFO} />
                {model.loadError ? (
                  <LoadFailure model={model} announce />
                ) : (
                  <DeliveryPanel model={model} />
                )}
              </section>
              <section
                role="region"
                aria-label="Registry health"
                className="min-w-0 rounded-xl border border-edge bg-panel p-3"
              >
                <PanelHeading
                  icon={ShieldCheckIcon}
                  tone="good"
                  title="Registry health"
                  info={HEALTH_INFO}
                />
                {model.loadError ? (
                  <LoadFailure model={model} announce={false} />
                ) : (
                  <HealthPanel model={model} />
                )}
              </section>
            </div>
          </>
        )}
      </PageContainer>
    </div>
  );
}

function PanelHeading({
  icon: Icon,
  tone,
  title,
  info,
}: {
  icon: typeof SendIcon;
  tone: 'accent' | 'good';
  title: string;
  info?: AdminInfo;
}) {
  return (
    <div className="mb-2 flex items-center gap-1">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Icon
          className={cn('h-3.5 w-3.5', tone === 'good' ? 'text-good' : 'text-accent')}
          aria-hidden="true"
        />
        {title}
      </h2>
      {info ? <InfoButton info={info} label={`About ${title}`} icon={Icon} /> : null}
    </div>
  );
}

function LoadFailure({ model, announce }: { model: TemplatesModel; announce: boolean }) {
  return (
    // `announce` on exactly one panel: the same failure renders in three, and
    // three role="alert" nodes is the message read three times.
    <div {...(announce ? { role: 'alert' } : {})} className="flex flex-col items-start gap-1.5">
      <p className="text-xs text-bad">Could not load the mail registry.</p>
      <p className="text-[11px] text-ink3">{model.loadError}</p>
      <p className="text-[11px] text-ink3">In-app templates are still listed in the registry.</p>
      <button tabIndex={0} type="button" className={btnCls} onClick={() => void model.reload()}>
        <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

import { useMemo } from 'react';
import {
  AlertTriangleIcon,
  AppWindowIcon,
  FileCode2Icon,
  InfoIcon,
  MailIcon,
  RefreshCwIcon,
  SendIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';
import { consoleChrome } from '@admin/shell/console';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { type TemplateWarning } from './templateRows';
import { type TemplatesModel } from './useTemplatesModel';
import { DetailChip } from './templatesPanelPrimitives';

/**
 * The registry at a glance: what kinds of template exist, whether mail can
 * leave this deploy, and how many health notes are waiting.
 */
export function RegistrySummary({ model }: { model: TemplatesModel }) {
  const counts = useMemo(() => {
    const messages = model.rows.filter((row) => row.kind === 'message');
    const templates = model.rows.filter((row) => row.kind === 'template');
    const inApp = model.rows.filter((row) => row.kind === 'in-app');
    return {
      messages: messages.length,
      templated: messages.filter((row) => row.templateId).length,
      templates: templates.length,
      unused: templates.filter((row) => row.usedBy.length === 0).length,
      inApp: inApp.length,
      editable: inApp.filter((row) => row.editorPath).length,
    };
  }, [model.rows]);
  const delivery = model.delivery;
  const attention = model.warnings.filter((warning) => warning.severity === 'warn').length;
  return (
    <StatGrid className="xl:grid-cols-5">
      <StatCard
        icon={MailIcon}
        label="Email messages"
        value={model.mailRegistryLoaded ? counts.messages : '—'}
        sub={
          model.mailRegistryLoaded
            ? `${counts.templated} render through a template`
            : 'Mail registry not loaded'
        }
        {...(model.mailRegistryLoaded && counts.messages > 0
          ? {
              ring: {
                value: counts.templated,
                max: counts.messages,
                label: 'Messages rendered through a template',
              },
            }
          : {})}
        info={{ summary: 'Every email the API can send, each with its subject and trigger.' }}
      />
      <StatCard
        icon={FileCode2Icon}
        label="Email templates"
        value={model.mailRegistryLoaded ? counts.templates : '—'}
        tone="info"
        sub={
          model.mailRegistryLoaded
            ? counts.unused > 0
              ? `${counts.unused} not used by any message`
              : 'All used by a message'
            : 'Mail registry not loaded'
        }
        info={{
          summary:
            'The compiled layouts messages render through, with their variables. Edited as code, not here.',
        }}
      />
      <StatCard
        icon={AppWindowIcon}
        label="In-app templates"
        value={counts.inApp}
        tone="neutral"
        sub={`${counts.editable} with a console editor`}
        info={{
          summary:
            'Data definitions the app ships — plan templates, interview rubrics, memory-scene starters — and where each is edited.',
        }}
      />
      <StatCard
        icon={SendIcon}
        label="Outbound mail"
        value={delivery ? (delivery.configured ? 'Live' : 'Off') : '—'}
        tone={delivery ? (delivery.configured ? 'good' : 'bad') : 'neutral'}
        alarm={delivery ? !delivery.configured : false}
        sub={
          delivery
            ? delivery.configured
              ? `via ${delivery.provider}`
              : 'Sends are logged and dropped'
            : 'No answer from the API yet'
        }
        info={{
          summary: 'Whether this deploy can deliver mail at all. Details in the Delivery panel.',
        }}
      />
      <StatCard
        icon={ShieldCheckIcon}
        label="Health notes"
        value={model.warnings.length}
        tone={attention > 0 ? 'warn' : 'good'}
        sub={
          attention > 0
            ? `${attention} ${attention === 1 ? 'needs' : 'need'} attention`
            : 'Nothing needs attention'
        }
        info={{ summary: 'Entries in the Registry health panel; amber ones affect delivery.' }}
      />
    </StatGrid>
  );
}

export function DeliveryPanel({ model }: { model: TemplatesModel }) {
  const delivery = model.delivery;
  if (!delivery) {
    return (
      <div className={consoleChrome.empty}>
        <span>Delivery status comes from the API, which has not answered yet on this load.</span>
        <button tabIndex={0} type="button" className={btnCls} onClick={() => void model.reload()}>
          <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border px-2.5 py-1.5',
          delivery.configured
            ? 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)]'
            : 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)]',
        )}
      >
        <MailIcon
          className={cn('h-4 w-4 shrink-0', delivery.configured ? 'text-good' : 'text-bad')}
          aria-hidden="true"
        />
        <p className="text-xs font-semibold text-ink">
          {delivery.configured
            ? `Outbound email is live via ${delivery.provider}`
            : 'Outbound email is not configured'}
        </p>
      </div>
      <dl className="flex flex-col gap-1.5">
        <DetailChip label="From" value={delivery.from || '— unset —'} />
        <DetailChip label="Ops inbox" value={delivery.contactTo || '— unset —'} />
        <DetailChip label="App URL" value={delivery.appBaseUrl || '— unset —'} />
      </dl>
      {delivery.configured ? (
        <AdminDisclosure summary="What happens when a send fails">
          <p className="text-[12px] leading-relaxed text-ink3">
            Sends are best-effort throughout: a delivery failure is logged and never fails the
            operation that triggered it, so a customer can miss a mail without anything else going
            wrong.
          </p>
        </AdminDisclosure>
      ) : (
        <p className="text-[12px] leading-relaxed text-ink3">
          Every send in this registry is logged and dropped. Set RESEND_API_KEY or SMTP_HOST
          alongside SMTP_FROM to enable delivery.
        </p>
      )}
    </div>
  );
}

/** The template a "not used by any message" note is about, when it is listed. */
function warningTemplateKey(warning: TemplateWarning, model: TemplatesModel): string | null {
  if (!warning.id.startsWith('unused-')) return null;
  const key = `template:${warning.id.slice('unused-'.length)}`;
  return model.rows.some((row) => row.key === key) ? key : null;
}

export function HealthPanel({ model }: { model: TemplatesModel }) {
  const setSelectedKey = model.setSelectedKey;
  const detail = useDetailRows({
    rows: model.warnings,
    keyOf: (warning) => warning.id,
    build: (warning) => {
      const templateKey = warningTemplateKey(warning, model);
      return {
        title: warning.title,
        subtitle: 'Registry health',
        icon: warning.severity === 'warn' ? AlertTriangleIcon : InfoIcon,
        badges: (
          <span
            className={cn(
              'text-[12px] font-semibold',
              warning.severity === 'warn' ? 'text-warn' : 'text-ink3',
            )}
          >
            {warning.severity === 'warn' ? 'Needs attention' : 'For information'}
          </span>
        ),
        body: (
          <AdminDetailSection
            title="What it means"
            fields={[
              { label: 'Detail', value: warning.detail, wide: true },
              { label: 'Check', value: <code>{warning.id}</code> },
            ]}
          />
        ),
        ...(templateKey
          ? {
              actions: (
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  onClick={() => setSelectedKey(templateKey)}
                >
                  <FileCode2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  Show the template
                </button>
              ),
            }
          : {}),
      };
    },
  });
  if (model.warnings.length === 0) {
    return (
      <div className={consoleChrome.empty}>
        Every template is described, renders, and is used by at least one message.
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Registry health notes">
      {model.warnings.map((warning, index) => (
        <li
          key={warning.id}
          {...detail.rowProps(
            index,
            cn(
              'flex gap-2 rounded-lg border p-2',
              warning.severity === 'warn'
                ? 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]'
                : 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)]',
            ),
          )}
        >
          {warning.severity === 'warn' ? (
            <AlertTriangleIcon
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn"
              aria-hidden="true"
            />
          ) : (
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">{warning.title}</p>
            <p
              className={cn(
                'mt-0.5 text-[12px] leading-relaxed text-ink3',
                // The sidebar carries the whole explanation once a note is clickable.
                detail.enabled && 'line-clamp-2',
              )}
            >
              {warning.detail}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

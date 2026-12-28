import { RefreshCwIcon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { StatusCode } from '@linearbits/design/ui/TelemetryPrimitives';
import { stampedTime } from '@admin/lib/format';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure, AdminJsonDisclosure } from '@admin/shell/InfoPopover';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import {
  type ClientErrorGroup,
  type ClientErrorReport,
  type ClientErrorStatus,
  type ClientErrorWindow,
} from './clientErrorsApi';
import { STATUS_TONE, statusOf } from './clientErrorsHelpers';

export function StatusChip({ status }: { status: ClientErrorStatus }) {
  return <StatusCode code={status} tone={STATUS_TONE[status]} />;
}

export function LatestReport({ latest, count }: { latest: ClientErrorReport; count: number }) {
  return (
    <div className="space-y-1">
      <p className="truncate text-[10px] text-ink3" title={latest.url}>
        {latest.url || 'no url'}
      </p>
      {latest.stack ? (
        <CodeBlock
          code={latest.symbolicatedStack || latest.stack}
          preClassName="max-h-40 overflow-auto p-1.5 text-[10px] leading-4"
        />
      ) : (
        <p className="text-[11px] text-ink3">No stack captured.</p>
      )}
      <p className="text-[10px] text-ink3">
        {count} recent report{count === 1 ? '' : 's'} · latest {stampedTime(latest.receivedAt)}
      </p>
    </div>
  );
}

export function ClientErrorDetailSections({
  group,
  window,
  reports,
  detailError,
  onRetry,
}: {
  group: ClientErrorGroup;
  window: ClientErrorWindow;
  reports: ClientErrorReport[] | null;
  detailError: string;
  onRetry: () => void;
}) {
  const status = statusOf(group);
  const latest = reports?.[0];
  const extras = latest ? { ...latest.tags, ...latest.extra } : {};
  return (
    <>
      <AdminDetailSection
        title="Group"
        fields={[
          {
            label: 'Fingerprint',
            value: <span className="break-all font-mono text-[11px]">{group.fingerprint}</span>,
          },
          {
            label: 'Message',
            value: <span className="whitespace-pre-wrap">{group.message}</span>,
            wide: true,
          },
          { label: 'Where', value: group.where },
          { label: 'App', value: group.app },
          { label: 'Release', value: group.release },
          { label: `Reports · ${window}`, value: group.count.toLocaleString() },
          { label: 'Signed-in accounts', value: group.affectedUsers.toLocaleString() },
          { label: 'First seen', value: stampedTime(group.firstSeen) },
          { label: 'Last seen', value: stampedTime(group.lastSeen) },
        ]}
      />
      <AdminDetailSection
        title="Triage"
        fields={[
          { label: 'Status', value: <StatusChip status={status} /> },
          {
            label: 'Note',
            value: group.note ? (
              <span className="whitespace-pre-wrap">{group.note}</span>
            ) : (
              <span className="text-ink3">No note yet</span>
            ),
            wide: true,
          },
        ]}
      />
      <AdminDetailSection title="Latest report">
        {detailError ? (
          <div className="text-[11px] text-ink3" role="alert">
            <p>Detail unavailable: {detailError}</p>
            <button tabIndex={0} type="button" className={cn(btnCls, 'mt-1')} onClick={onRetry}>
              <RefreshCwIcon className="h-3 w-3" aria-hidden="true" /> Retry detail
            </button>
          </div>
        ) : !reports ? (
          <LoadingLine>Loading error reports…</LoadingLine>
        ) : !latest ? (
          <p className="text-[11px] text-ink3">No reports left in this window.</p>
        ) : (
          <div className="space-y-2">
            <AdminDetailSection
              className="!mb-2"
              fields={[
                {
                  label: 'URL',
                  value: <span className="break-all">{latest.url || 'no url'}</span>,
                  wide: true,
                },
                { label: 'Received', value: stampedTime(latest.receivedAt) },
                {
                  label: 'Occurred',
                  value: latest.occurredAt ? stampedTime(latest.occurredAt) : '',
                },
                { label: 'Release', value: latest.release },
                {
                  label: 'Account',
                  value: latest.profileId ? (
                    <span className="break-all font-mono text-[11px]">{latest.profileId}</span>
                  ) : (
                    'signed out'
                  ),
                },
                { label: 'Browser', value: latest.userAgent, wide: true },
              ]}
            />
            {latest.stack ? (
              <CodeBlock
                code={latest.symbolicatedStack || latest.stack}
                preClassName="max-h-64 overflow-auto p-2 text-[10px] leading-4"
              />
            ) : (
              <p className="text-[11px] text-ink3">No stack captured.</p>
            )}
            {Object.keys(extras).length > 0 ? (
              <AdminJsonDisclosure summary="Tags and extra fields" value={extras} />
            ) : null}
            {reports.length > 1 ? (
              <AdminDisclosure summary={`${reports.length} recent reports`}>
                <ul className="space-y-1 text-[11px]">
                  {reports.map((report) => (
                    <li
                      key={report.id}
                      className="rounded-md border border-[color:color-mix(in_srgb,var(--border)_55%,transparent)] px-2 py-1"
                    >
                      <span className="block tabular-nums text-ink2">
                        {stampedTime(report.receivedAt)}
                      </span>
                      <span className="block truncate text-ink3" title={report.url}>
                        {report.url || 'no url'}
                      </span>
                    </li>
                  ))}
                </ul>
              </AdminDisclosure>
            ) : null}
          </div>
        )}
      </AdminDetailSection>
    </>
  );
}

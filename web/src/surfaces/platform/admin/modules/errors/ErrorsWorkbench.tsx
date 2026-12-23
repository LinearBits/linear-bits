import { BugIcon, BellIcon, RotateCcwIcon, LayersIcon } from 'lucide-react';
import {
  PageContainer,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
} from '@linearbits/design/ui/PageLayout';
import { SourceMapUpload } from './SourceMapUpload';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { ClientErrorsPanel } from '@admin/modules/dashboard/ClientErrorsPanel';

export function ErrorsWorkbench() {
  return (
    <div className="flex h-full min-h-0 flex-col bg-studio">
      <ModuleHeader
        icon={BugIcon}
        title="Error reporting"
        subtitle="Capture, investigate, resolve"
        accent="#f87171"
      />
      <div className="min-h-0 flex-1 overflow-auto py-4">
        <PageContainer size="large" className="flex min-h-full flex-col gap-4">
          <section className="grid gap-3 md:grid-cols-3" aria-label="Error reporting workflow">
            {[
              {
                icon: LayersIcon,
                title: 'One inbox',
                text: 'Browser crashes and backend failures, searchable by message, location, and release.',
              },
              {
                icon: RotateCcwIcon,
                title: 'Recurrence stays visible',
                text: 'Resolved groups reopen when a new report arrives. Muted groups stay muted.',
              },
              {
                icon: BellIcon,
                title: 'Operational alerts',
                text: 'Review delivery and acknowledge alerts in System → Alerts.',
              },
            ].map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="rounded-[var(--radius)] border border-border-default bg-surface-100 p-3.5"
              >
                <Icon className="mb-2.5 h-4 w-4 text-foreground-lighter" aria-hidden="true" />
                <h2 className="heading-default text-ink">{title}</h2>
                <p className="mt-1 text-xs leading-5 text-foreground-light">{text}</p>
              </div>
            ))}
          </section>
          <SourceMapUpload />
          <PageSplitSection
            compact
            className="flex min-h-[28rem] flex-1 flex-col rounded-[var(--radius)] border border-border-default bg-surface-100 p-4"
            aria-label="Error inbox"
          >
            <PageSectionMeta className="border-b border-border-default pb-3">
              <PageSectionSummary>
                <PageSectionTitle className="text-base">Issue inbox</PageSectionTitle>
                <PageSectionDescription>
                  Inspect a failure, compare its release and stack trace, and record the fix.
                </PageSectionDescription>
              </PageSectionSummary>
            </PageSectionMeta>
            <ClientErrorsPanel workbench />
          </PageSplitSection>
        </PageContainer>
      </div>
    </div>
  );
}

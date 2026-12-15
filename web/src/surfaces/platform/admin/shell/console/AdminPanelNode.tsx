import { memo, useId, type ReactNode } from 'react';
import { AdminPanelKindProvider } from '@admin/shell/forms/adminFormUi';
import { AdminPanelErrorBoundary } from './AdminPanelErrorBoundary';
import { useAdminPanel } from './panelContext';
import type { AdminPanelData } from './types';

export type AdminPanelNodeProps = {
  data: AdminPanelData;
};

function AdminPanelContent({
  kind,
  renderPanel,
}: {
  kind: string;
  renderPanel: (kind: string) => ReactNode;
}) {
  return renderPanel(kind);
}

/** One titled card in a console view: a header naming it and the module's body. */
function AdminPanelNodeInner({ data }: AdminPanelNodeProps) {
  const { renderPanel } = useAdminPanel();
  const titleId = `admin-panel-${useId().replaceAll(':', '')}-title`;

  return (
    <div
      className="admin-console-panel flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border bg-panel"
      style={{ ['--panel-accent' as string]: data.accent }}
      data-panel-kind={data.kind}
      role="region"
      aria-labelledby={titleId}
    >
      <header className="admin-console-panel__header relative flex min-h-10 shrink-0 items-center gap-2 border-b px-3 py-1">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: data.accent }}
          aria-hidden
        />
        <h2
          id={titleId}
          className="admin-console-panel__title min-w-0 flex-1 truncate text-sm font-semibold text-ink"
        >
          {data.title}
          <span className="sr-only"> panel</span>
        </h2>
      </header>
      <div className="admin-console-panel__body min-h-0 grow overflow-auto p-3">
        {/* Anything inside the body that reports unsaved changes is owned by
            this channel, so a view change can tell which panel holds the edits. */}
        <AdminPanelErrorBoundary kind={data.kind} title={data.title}>
          <AdminPanelKindProvider kind={data.kind}>
            <AdminPanelContent kind={data.kind} renderPanel={renderPanel} />
          </AdminPanelKindProvider>
        </AdminPanelErrorBoundary>
      </div>
    </div>
  );
}

export const AdminPanelNode = memo(AdminPanelNodeInner);

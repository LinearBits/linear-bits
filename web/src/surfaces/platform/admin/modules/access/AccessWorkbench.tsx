import { useCallback, useState } from 'react';
import { RefreshCwIcon, ShieldCheckIcon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import {
  btnCls,
  ErrorRetry,
  LoadingLine,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import { countLabel } from '@/lib/utils/plural';
import { AccessPermissionsWorkspace } from './AccessPermissionsWorkspace';
import { AccessTeamTable, AddTeammatePopover } from './AccessTeamPanel';
import { accessIdentity } from './accessPresentation';
import { useAccessModel } from './useAccessModel';

const ACCESS_TITLE = 'Admin Access';
const ACCESS_SUBTITLE = 'Grant company teammates access to specific admin modules.';

export function AccessWorkbench() {
  const model = useAccessModel();
  const { toast } = useToast();
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    { kind: 'select'; id: string } | { kind: 'add' } | { kind: 'reload' } | null
  >(null);

  const commit = useCallback(async () => {
    const res = await model.save();
    if (res.ok) toast('Console access saved', 'good');
    else toast(res.error ?? 'Could not save access', 'bad');
    return res.ok;
  }, [model, toast]);

  useUnsavedChangesWarning(model.dirty);

  const requestSelect = (id: string) => {
    if (model.saving) return;
    setOpenRowMenuId(null);
    if (id === model.selectedId) return;
    if (model.dirty) {
      setPendingDiscardAction({ kind: 'select', id });
      return;
    }
    model.select(id);
  };

  const requestReload = () => {
    if (model.saving) return;
    if (model.dirty) {
      setPendingDiscardAction({ kind: 'reload' });
      return;
    }
    model.reload();
  };

  const requestAdd = () => {
    if (model.saving) return;
    if (model.dirty) {
      setPendingDiscardAction({ kind: 'add' });
      return;
    }
    setAddOpen((open) => !open);
  };

  const requestCommit = () => {
    if (model.selected && model.draft?.role === '' && model.selected.admin_role !== '') {
      setRemoveConfirmOpen(true);
      return;
    }
    void commit();
  };

  useAdminSaveShortcut(requestCommit, model.dirty && !model.saving);
  const selected = model.selected;

  const domainSummary = model.allowedDomains.length
    ? model.allowedDomains.map((domain) => `@${domain}`).join(', ')
    : 'the configured admin domain';

  return (
    <div data-testid="access-page" className="admin-access-page admin-workbench-shell bg-bg">
      <ModuleHeader
        icon={ShieldCheckIcon}
        title={ACCESS_TITLE}
        subtitle={ACCESS_SUBTITLE}
        accent="#a78bfa"
        actions={
          <button
            tabIndex={model.loading || model.saving ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={model.loading || model.saving}
            onClick={requestReload}
          >
            <RefreshCwIcon
              className={cn('h-3.5 w-3.5', model.loading && 'animate-spin')}
              aria-hidden="true"
            />{' '}
            Refresh
          </button>
        }
      />
      <PageContainer
        size="large"
        className="admin-workbench-shell__body flex flex-col gap-3 p-3 sm:px-3"
      >
        {model.loading ? (
          <div className="grid min-h-60 place-items-center rounded-xl border border-edge bg-panel p-3">
            <LoadingLine>Loading admin access…</LoadingLine>
          </div>
        ) : model.error ? (
          <ErrorRetry layout="banner" message={model.error} onRetry={model.reload} />
        ) : (
          <div className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(22rem,0.95fr)]">
            <section
              data-testid="panel-team"
              aria-labelledby="console-team-title"
              className="flex min-h-[32rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-3 py-2">
                <div>
                  <h2 id="console-team-title" className="text-sm font-semibold text-ink">
                    Console team
                  </h2>
                  <p className="text-[11px] text-ink3">
                    {countLabel(model.admins.length, 'person', 'people')} with console access · New
                    admins must use {domainSummary}
                  </p>
                </div>
                <AddTeammatePopover
                  model={model}
                  open={addOpen}
                  onOpenChange={setAddOpen}
                  onRequestOpen={requestAdd}
                />
              </div>
              <AccessTeamTable
                admins={model.admins}
                selectedId={model.selectedId}
                onSelect={requestSelect}
                emailEligible={model.emailEligible}
                openMenuId={openRowMenuId}
                onMenuChange={setOpenRowMenuId}
              />
            </section>
            <AccessPermissionsWorkspace model={model} onSave={requestCommit} />
          </div>
        )}
      </PageContainer>
      <ConfirmDialog
        open={pendingDiscardAction !== null}
        onClose={() => setPendingDiscardAction(null)}
        title="Discard unsaved access changes?"
        description={
          selected
            ? `Changes to ${accessIdentity(selected)} have not been saved. Continue and discard them?`
            : 'Continue and discard the unsaved permission changes?'
        }
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          const pending = pendingDiscardAction;
          if (!pending) return;
          model.reset();
          setPendingDiscardAction(null);
          if (pending.kind === 'select') model.select(pending.id);
          else if (pending.kind === 'add') setAddOpen(true);
          else model.reload();
        }}
      />
      <ConfirmDialog
        open={removeConfirmOpen}
        onClose={() => setRemoveConfirmOpen(false)}
        title="Remove console access?"
        description={
          selected
            ? `${accessIdentity(selected)} will lose access to every admin page immediately after this change is saved.`
            : ''
        }
        confirmLabel="Remove access"
        destructive
        onConfirm={async () => {
          const res = await model.save();
          if (!res.ok) throw new Error(res.error ?? 'Could not save access');
          toast('Console access saved', 'good');
        }}
      />
    </div>
  );
}

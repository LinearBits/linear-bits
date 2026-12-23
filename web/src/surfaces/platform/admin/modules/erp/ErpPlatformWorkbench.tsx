import { useState } from 'react';
import {
  ActivityIcon,
  ExternalLinkIcon,
  FlagIcon,
  RefreshCwIcon,
  ServerCogIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { btnCls, LoadingLine, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { GuardedLink, useGuardedAction, useGuardedNavigate } from '@admin/shell/navigationGuard';
import { useAdminModulePermission, useIsPlatformOwner } from '@admin/shell/useAdminPermission';
import {
  ErpPlatformConsole,
  isErpPlatformTab,
  refreshErpPlatformConsole,
  type ErpPlatformTab,
} from '@erp-platform/ErpPlatformConsole';
import { ErpRuntimeOfflineNotice } from '@erp-platform/ErpRuntimeOfflineNotice';
import { useErpRuntimeState } from '@/lib/erpPlatform/runtimeStatus';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';

export function ErpPlatformWorkbench() {
  const [params, setParams] = useSearchParams();
  const [dirty, setDirty] = useState(false);
  useUnsavedChangesWarning(dirty);
  const guard = useGuardedAction();
  const navigate = useGuardedNavigate();
  const isOwner = useIsPlatformOwner();
  const canManageGrant = useAdminModulePermission('erp-platform', 'manage');
  const canManage = isOwner || canManageGrant;
  const runtime = useErpRuntimeState();
  const accessLabel = isOwner ? 'Owner' : canManage ? 'Can manage' : 'View only';
  const runtimeLabel =
    runtime.state === 'running' ? 'Running' : runtime.state === 'offline' ? 'Offline' : 'Checking';
  const erpHref = pagePath('erp');

  const rawTab = params.get('tab');
  const activeTab: ErpPlatformTab = isErpPlatformTab(rawTab) ? rawTab : 'tenants';

  const setTab = (next: ErpPlatformTab) => {
    setParams(
      (prev) => {
        const copy = new URLSearchParams(prev);
        copy.set('tab', next);
        return copy;
      },
      { replace: true },
    );
  };

  return (
    <div className="@container/erp-platform flex h-full min-h-0 min-w-0 flex-col bg-bg text-ink">
      <ModuleHeader
        icon={ServerCogIcon}
        title="ERP Platform Ops"
        accent="var(--accent)"
        meta={
          <>
            <span
              role="status"
              aria-label="ERP runtime"
              className="sr-only @2xl/erp-platform:not-sr-only @2xl/erp-platform:inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2 py-1 text-xs text-ink2"
            >
              <span
                aria-hidden
                className={`size-1.5 rounded-full ${runtime.state === 'running' ? 'bg-good' : runtime.state === 'offline' ? 'bg-warn' : 'bg-ink3'}`}
              />
              {runtimeLabel}
            </span>
            <span className="hidden text-xs text-ink3 @5xl/erp-platform:inline">{accessLabel}</span>
          </>
        }
        actions={
          <div className="flex min-w-0 items-center gap-1">
            <a
              href={erpHref}
              aria-label="ERP Workspace"
              title="ERP Workspace"
              className={btnCls}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                guard(() => navigateToAppUrl(erpHref));
              }}
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden @xl/erp-platform:inline">ERP Workspace</span>
            </a>
            <button
              tabIndex={0}
              type="button"
              aria-label="Refresh"
              title={
                dirty
                  ? 'Save or discard your ERP settings draft before refreshing'
                  : 'Refresh ERP data'
              }
              onClick={refreshErpPlatformConsole}
              className={btnCls}
              disabled={runtime.state !== 'running' || dirty}
            >
              <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden @xl/erp-platform:inline">Refresh</span>
            </button>
          </div>
        }
      />
      <div
        role="region"
        aria-label="ERP platform console"
        aria-busy={runtime.state === 'checking'}
        className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain p-3 @2xl/erp-platform:p-4 @5xl/erp-platform:p-5"
      >
        {runtime.state === 'checking' ? (
          <LoadingLine>Checking the ERP runtime…</LoadingLine>
        ) : runtime.state === 'offline' ? (
          <ErpRuntimeOfflineNotice
            reason={runtime.reason}
            actions={
              <>
                <GuardedLink to="/admin/flags" className={btnCls}>
                  <FlagIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Feature flags
                </GuardedLink>
                <GuardedLink to="/admin/system" className={btnCls}>
                  <ActivityIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  System health
                </GuardedLink>
              </>
            }
          />
        ) : (
          <ErpPlatformConsole
            tab={activeTab}
            onTabChange={setTab}
            onDirtyChange={setDirty}
            canManage={canManage}
            isOwner={isOwner}
            initialUserQuery={params.get('q') ?? undefined}
            onInspectPadAccount={(identifier) =>
              navigate(`/admin/users?q=${encodeURIComponent(identifier)}`)
            }
            onOpenAccessGrants={() => navigate('/admin/access')}
          />
        )}
      </div>
    </div>
  );
}

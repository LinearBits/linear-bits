import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useState } from 'react';
import { PlusIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { countLabel } from '@/lib/utils/plural';
import {
  createMcpExternalServer,
  deleteMcpExternalServer,
  syncMcpExternalServer,
  updateMcpExternalServer,
  type McpAuditEntry,
  type McpExternalServer,
} from '@/platform/api/mcpApi';

export function McpExternalServersPanel({
  servers,
  readOnly,
  onChanged,
  onReloadOverview,
}: {
  servers: McpExternalServer[];
  readOnly: boolean;
  onChanged: () => void;
  onReloadOverview: () => void;
}) {
  const [srvName, setSrvName] = useState('');
  const [srvUrl, setSrvUrl] = useState('');
  const [srvAuth, setSrvAuth] = useState<'none' | 'bearer' | 'headers'>('none');
  const [srvSecret, setSrvSecret] = useState('');
  const [srvAllowCoach, setSrvAllowCoach] = useState(true);
  const [srvSaving, setSrvSaving] = useState(false);
  const [srvError, setSrvError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || srvSaving) return;
    setSrvError(null);
    setSrvSaving(true);
    try {
      await createMcpExternalServer({
        name: srvName.trim(),
        endpointUrl: srvUrl.trim(),
        authType: srvAuth,
        ...(srvAuth !== 'none' && srvSecret.trim() ? { secret: srvSecret.trim() } : {}),
        allowInCoach: srvAllowCoach,
      });
      setSrvName('');
      setSrvUrl('');
      setSrvSecret('');
      onChanged();
    } catch (err) {
      setSrvError(err instanceof Error ? err.message : 'Could not add MCP server.');
    } finally {
      setSrvSaving(false);
    }
  };

  const handleSyncServer = async (id: string) => {
    if (readOnly || syncingId || busyId) return;
    setActionError(null);
    setSyncingId(id);
    try {
      await syncMcpExternalServer(id);
      onChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not sync MCP server.');
    } finally {
      setSyncingId(null);
    }
  };

  const handleServerUpdate = async (
    id: string,
    patch: Parameters<typeof updateMcpExternalServer>[1],
    reload: () => void,
  ) => {
    if (readOnly || busyId || syncingId) return;
    setActionError(null);
    setBusyId(id);
    try {
      await updateMcpExternalServer(id, patch);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update MCP server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteServer = async (id: string, name: string) => {
    if (readOnly || busyId || syncingId) return;
    const confirmed = await requestConfirm({
      title: `Delete ${name}?`,
      body: 'Its address and saved credentials are removed, and AI Coach loses its tools. This cannot be undone.',
      confirmLabel: 'Delete server',
    });
    if (!confirmed) return;
    setActionError(null);
    setBusyId(id);
    try {
      await deleteMcpExternalServer(id);
      onChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete MCP server.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {!readOnly ? (
        <form
          onSubmit={(e) => void handleAddServer(e)}
          className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-75 p-3.5"
        >
          <h4 className="heading-meta text-foreground-lighter">
            Add external Streamable HTTP MCP server
          </h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              aria-label="External MCP server name"
              value={srvName}
              onChange={(e) => setSrvName(e.target.value)}
              placeholder="Server name (e.g. GitHub Docs)"
              className="rounded-md border border-border-control bg-field px-3 py-1.5 text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
            />
            <input
              type="url"
              required
              aria-label="External MCP server HTTPS URL"
              value={srvUrl}
              onChange={(e) => setSrvUrl(e.target.value)}
              placeholder="https://mcp.example.com/mcp"
              className="rounded-md border border-border-control bg-field px-3 py-1.5 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="External MCP server authentication method"
              value={srvAuth}
              onChange={(e) => {
                setSrvAuth(e.target.value as 'none' | 'bearer' | 'headers');
                setSrvSecret('');
              }}
              className="rounded-md border border-border-control bg-field px-2.5 py-1.5 text-xs text-ink focus:border-border-brand focus:outline-none"
            >
              <option value="none">No auth</option>
              <option value="bearer">Bearer token</option>
              <option value="headers">Custom headers (JSON)</option>
            </select>
            {srvAuth !== 'none' ? (
              <input
                type="password"
                required
                aria-label={srvAuth === 'headers' ? 'Custom headers as JSON' : 'Bearer token'}
                value={srvSecret}
                onChange={(e) => setSrvSecret(e.target.value)}
                placeholder={srvAuth === 'headers' ? '{"X-Api-Key":"secret"}' : 'Bearer token'}
                className="min-w-[14rem] flex-1 rounded-md border border-border-control bg-field px-3 py-1.5 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
              />
            ) : null}
            <label className="inline-flex items-center gap-1.5 text-xs text-foreground-light">
              <input
                type="checkbox"
                checked={srvAllowCoach}
                onChange={(e) => setSrvAllowCoach(e.target.checked)}
              />
              Allow in AI Coach
            </label>
            <Button type="submit" variant="primary" loading={srvSaving}>
              <PlusIcon className="size-3.5" aria-hidden />
              Connect server
            </Button>
          </div>
          {srvError ? (
            <p role="alert" className="text-xs text-bad">
              {srvError}
            </p>
          ) : null}
        </form>
      ) : null}

      {actionError ? (
        <p role="alert" className="text-xs text-bad">
          {actionError}
        </p>
      ) : null}

      {servers.length === 0 ? (
        <p className="text-xs text-foreground-lighter">
          No external MCP servers connected yet. Add an HTTPS Streamable HTTP server above to make
          its tools available in AI Coach and the Playground.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {servers.map((srv) => (
            <li
              key={srv.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-100 p-3 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{srv.name}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      srv.lastStatus === 'connected'
                        ? 'border-border-brand bg-brand-200/40 text-good'
                        : 'border-border-warning bg-warnbg text-warn'
                    }`}
                  >
                    {srv.lastStatus || 'pending'}
                  </span>
                  <span className="text-foreground-light">
                    {countLabel((srv.tools ?? []).length, 'tool')} ·{' '}
                    {countLabel((srv.resources ?? []).length, 'resource')} ·{' '}
                    {countLabel((srv.prompts ?? []).length, 'prompt')}
                  </span>
                </div>
                <code className="mt-1 block truncate rounded border border-border-muted bg-field px-2 py-0.5 font-mono text-[11px] text-foreground-light">
                  {srv.endpointUrl}
                </code>
                {srv.lastError ? (
                  <p className="mt-1 text-[11px] text-bad">{srv.lastError}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 text-[11px] text-ink2">
                  <input
                    type="checkbox"
                    aria-label={`${srv.name} enabled`}
                    disabled={readOnly || busyId === srv.id || syncingId === srv.id}
                    checked={srv.enabled}
                    onChange={(e) => {
                      void handleServerUpdate(srv.id, { enabled: e.target.checked }, onChanged);
                    }}
                  />
                  Enabled
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-ink2">
                  <input
                    type="checkbox"
                    aria-label={`Allow ${srv.name} in AI Coach`}
                    disabled={readOnly || busyId === srv.id || syncingId === srv.id}
                    checked={srv.allowInCoach}
                    onChange={(e) => {
                      void handleServerUpdate(
                        srv.id,
                        { allowInCoach: e.target.checked },
                        onReloadOverview,
                      );
                    }}
                  />
                  AI Coach
                </label>
                <Button
                  variant="ghost"
                  disabled={readOnly || syncingId === srv.id || busyId === srv.id}
                  aria-label={`Sync ${srv.name}`}
                  onClick={() => void handleSyncServer(srv.id)}
                >
                  <RefreshCwIcon
                    className={`size-3.5 ${syncingId === srv.id ? 'animate-spin' : ''}`}
                    aria-hidden
                  />
                  Sync
                </Button>
                <Button
                  variant="ghost"
                  disabled={readOnly || busyId === srv.id || syncingId === srv.id}
                  aria-label={`Delete ${srv.name}`}
                  onClick={() => void handleDeleteServer(srv.id, srv.name)}
                >
                  <Trash2Icon className="size-3.5" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function McpAuditLogPanel({
  entries,
  loading,
  error,
  onRefresh,
}: {
  entries: McpAuditEntry[];
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h4 className="heading-meta text-foreground-lighter">Recent MCP Activity</h4>
        <Button variant="ghost" onClick={onRefresh}>
          <RefreshCwIcon className="size-3.5" aria-hidden />
          Refresh
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
      {entries.length === 0 ? (
        error ? null : (
          <p role="status" className="text-xs text-foreground-lighter">
            {loading ? 'Loading activity…' : 'No MCP calls recorded yet.'}
          </p>
        )
      ) : (
        <div className="overflow-auto rounded-lg border border-border-default bg-surface-100">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-default bg-surface-75 font-mono text-[11px] uppercase text-foreground-lighter">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Direction</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Target</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-muted">
              {entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-surface-75/60">
                  <td className="whitespace-nowrap px-3 py-2 text-foreground-light">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{entry.direction}</td>
                  <td className="px-3 py-2">{entry.actorName || '—'}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {entry.method} · {entry.target}
                  </td>
                  <td className="px-3 py-2">
                    {entry.ok ? (
                      <span className="font-medium text-good">OK</span>
                    ) : (
                      <span className="font-medium text-bad">
                        {entry.errorSummary || `Error ${entry.errorCode}`}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-foreground-light">
                    {entry.durationMs} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

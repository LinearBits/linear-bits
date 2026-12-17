import { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/shared/formControls';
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
        ...(srvSecret.trim() ? { secret: srvSecret.trim() } : {}),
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

  const handleDeleteServer = async (id: string) => {
    if (readOnly || busyId || syncingId) return;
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
          className="flex flex-col gap-3 rounded-xl border border-edge bg-panel2/40 p-3.5"
        >
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink2">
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
              className="rounded-lg border border-edge bg-panel px-3 py-1.5 text-xs text-ink"
            />
            <input
              type="url"
              required
              aria-label="External MCP server HTTPS URL"
              value={srvUrl}
              onChange={(e) => setSrvUrl(e.target.value)}
              placeholder="https://mcp.example.com/mcp"
              className="rounded-lg border border-edge bg-panel px-3 py-1.5 font-mono text-xs text-ink"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="External MCP server authentication method"
              value={srvAuth}
              onChange={(e) => setSrvAuth(e.target.value as 'none' | 'bearer' | 'headers')}
              className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink"
            >
              <option value="none">No auth</option>
              <option value="bearer">Bearer token</option>
              <option value="headers">Custom headers (JSON)</option>
            </select>
            {srvAuth !== 'none' ? (
              <input
                type="password"
                required
                value={srvSecret}
                onChange={(e) => setSrvSecret(e.target.value)}
                placeholder={srvAuth === 'headers' ? '{"X-Api-Key":"secret"}' : 'Bearer token'}
                className="min-w-[14rem] flex-1 rounded-lg border border-edge bg-panel px-3 py-1.5 font-mono text-xs text-ink"
              />
            ) : null}
            <label className="inline-flex items-center gap-1.5 text-xs text-ink2">
              <input
                type="checkbox"
                checked={srvAllowCoach}
                onChange={(e) => setSrvAllowCoach(e.target.checked)}
              />
              Allow in AI Coach
            </label>
            <Button type="submit" variant="primary" loading={srvSaving}>
              <Plus className="size-3.5" aria-hidden />
              Connect server
            </Button>
          </div>
          {srvError ? (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {srvError}
            </p>
          ) : null}
        </form>
      ) : null}

      {actionError ? (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {actionError}
        </p>
      ) : null}

      {servers.length === 0 ? (
        <p className="text-xs text-ink3">
          No external MCP servers connected yet. Add an HTTPS Streamable HTTP server above to make
          its tools available in AI Coach and the Playground.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {servers.map((srv) => (
            <li
              key={srv.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel p-3 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{srv.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      srv.lastStatus === 'connected'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {srv.lastStatus || 'pending'}
                  </span>
                  <span className="text-ink2">
                    {(srv.tools ?? []).length} tools · {(srv.resources ?? []).length} resources ·{' '}
                    {(srv.prompts ?? []).length} prompts
                  </span>
                </div>
                <code className="mt-0.5 block truncate font-mono text-[11px] text-ink2">
                  {srv.endpointUrl}
                </code>
                {srv.lastError ? (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    {srv.lastError}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 text-[11px] text-ink2">
                  <input
                    type="checkbox"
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
                  onClick={() => void handleSyncServer(srv.id)}
                >
                  <RefreshCw
                    className={`size-3.5 ${syncingId === srv.id ? 'animate-spin' : ''}`}
                    aria-hidden
                  />
                  Sync
                </Button>
                <Button
                  variant="ghost"
                  disabled={readOnly || busyId === srv.id || syncingId === srv.id}
                  aria-label={`Delete ${srv.name}`}
                  onClick={() => void handleDeleteServer(srv.id)}
                >
                  <Trash2 className="size-3.5" aria-hidden />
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
  error,
  onRefresh,
}: {
  entries: McpAuditEntry[];
  error?: string | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink2">
          Recent MCP Activity
        </h4>
        <Button variant="ghost" onClick={onRefresh}>
          <RefreshCw className="size-3.5" aria-hidden />
          Refresh
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
      {entries.length === 0 ? (
        <p className="text-xs text-ink3">No MCP calls recorded yet.</p>
      ) : (
        <div className="overflow-auto rounded-xl border border-edge">
          <table className="w-full text-left text-xs">
            <thead className="bg-panel2 text-[11px] uppercase text-ink2">
              <tr>
                <th className="px-3 py-2">Direction</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Target</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-3 py-2 font-mono text-[11px]">{entry.direction}</td>
                  <td className="px-3 py-2">{entry.actorName || '—'}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {entry.method} · {entry.target}
                  </td>
                  <td className="px-3 py-2">
                    {entry.ok ? (
                      <span className="text-emerald-700 dark:text-emerald-300">OK</span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400">
                        {entry.errorSummary || `Error ${entry.errorCode}`}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-ink2">{entry.durationMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

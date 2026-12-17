import { countLabel } from '@/lib/utils/plural';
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
}: {
  servers: McpExternalServer[];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const [srvName, setSrvName] = useState('');
  const [srvUrl, setSrvUrl] = useState('');
  const [srvAuth, setSrvAuth] = useState<'none' | 'bearer' | 'headers'>('none');
  const [srvSecret, setSrvSecret] = useState('');
  const [srvAllowCoach, setSrvAllowCoach] = useState(true);
  const [srvSaving, setSrvSaving] = useState(false);
  const [srvError, setSrvError] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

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

  const changeServer = async (id: string, apply: () => Promise<unknown>) => {
    if (readOnly || syncingId) return;
    setSrvError(null);
    setSyncingId(id);
    try {
      await apply();
      onChanged();
    } catch {
      setSrvError('Could not update the server. Try again.');
    } finally {
      setSyncingId(null);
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
                    {countLabel(srv.tools.length, 'tool')} ·{' '}
                    {countLabel(srv.resources.length, 'resource')} ·{' '}
                    {countLabel(srv.prompts.length, 'prompt')}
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
                    disabled={readOnly || !!syncingId}
                    checked={srv.enabled}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      void changeServer(srv.id, () => updateMcpExternalServer(srv.id, { enabled }));
                    }}
                  />
                  Enabled
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-ink2">
                  <input
                    type="checkbox"
                    disabled={readOnly || !!syncingId}
                    checked={srv.allowInCoach}
                    onChange={(e) => {
                      const allowInCoach = e.target.checked;
                      void changeServer(srv.id, () =>
                        updateMcpExternalServer(srv.id, { allowInCoach }),
                      );
                    }}
                  />
                  AI Coach
                </label>
                <Button
                  variant="ghost"
                  disabled={readOnly || !!syncingId}
                  onClick={() => void changeServer(srv.id, () => syncMcpExternalServer(srv.id))}
                >
                  <RefreshCw
                    className={`size-3.5 ${syncingId === srv.id ? 'animate-spin' : ''}`}
                    aria-hidden
                  />
                  Sync
                </Button>
                <Button
                  variant="ghost"
                  disabled={readOnly || !!syncingId}
                  aria-label={`Delete ${srv.name}`}
                  onClick={() => void changeServer(srv.id, () => deleteMcpExternalServer(srv.id))}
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
  onRefresh,
}: {
  entries: McpAuditEntry[];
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

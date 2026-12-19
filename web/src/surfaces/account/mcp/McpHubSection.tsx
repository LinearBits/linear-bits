import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Button } from '@/components/shared/formControls';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  createMcpPersonalToken,
  getMcpOverview,
  listMcpAuditLogs,
  revokeMcpConnectedApp,
  revokeMcpPersonalToken,
  type McpAuditEntry,
  type McpOverviewResponse,
} from '@/platform/api/mcpApi';
import { buildClientSnippets, buildOneClickInstallers, permissionSummary } from './mcpPermissions';
import { McpPlaygroundPanel } from './McpPlaygroundPanel';
import { McpAuditLogPanel, McpExternalServersPanel } from './McpServersAndAudit';

type HubTab = 'connect' | 'servers' | 'playground' | 'audit';

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const { copied, copy } = useCopyFeedback(2000);
  return (
    <Button
      variant="ghost"
      className="border border-border-control bg-control hover:border-border-control-hover"
      onClick={() => void copy(value)}
    >
      {copied ? (
        <Check className="size-3.5 text-good" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied ? 'Copied' : label}
    </Button>
  );
}

export function McpHubSection({ readOnly = false }: { readOnly?: boolean }) {
  const [tab, setTab] = useState<HubTab>('connect');
  const [overview, setOverview] = useState<McpOverviewResponse | null>(null);
  const [auditEntries, setAuditEntries] = useState<McpAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playgroundRefresh, setPlaygroundRefresh] = useState(0);

  // Client setup snippet selector
  const [snippetId, setSnippetId] = useState('claude-code');

  // New PAT form
  const [patName, setPatName] = useState('');
  const [patDays, setPatDays] = useState(90);
  const [patScopes, setPatScopes] = useState<string[]>(['learn:read', 'workspace:read']);
  const [patSaving, setPatSaving] = useState(false);
  const [newPlaintextPat, setNewPlaintextPat] = useState<string | null>(null);
  const [patError, setPatError] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [busyConnectId, setBusyConnectId] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError(null);
    getMcpOverview()
      .then((res) => {
        setOverview(res);
        if (res.supportedScopes.length) {
          setPatScopes((prev) => {
            const valid = prev.filter((s) => res.supportedScopes.includes(s));
            return valid.length ? valid : [res.supportedScopes[0]!];
          });
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load MCP Hub.'))
      .finally(() => setLoading(false));
  }, []);

  const loadAudit = useCallback(() => {
    setAuditError(null);
    listMcpAuditLogs(50)
      .then((res) => setAuditEntries(res.entries ?? []))
      .catch((e) => setAuditError(e instanceof Error ? e.message : 'Could not load audit log.'));
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'audit') loadAudit();
  }, [tab, loadAudit]);

  const handleCreatePat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || patSaving) return;
    setPatError(null);
    setNewPlaintextPat(null);
    setPatSaving(true);
    try {
      const res = await createMcpPersonalToken({
        name: patName.trim(),
        scopes: patScopes,
        expiresInDays: patDays,
      });
      setNewPlaintextPat(res.plaintext);
      setPatName('');
      loadOverview();
    } catch (err) {
      setPatError(err instanceof Error ? err.message : 'Could not create token.');
    } finally {
      setPatSaving(false);
    }
  };

  const handleRevokePat = async (id: string) => {
    if (readOnly || busyConnectId) return;
    setConnectError(null);
    setBusyConnectId(`pat:${id}`);
    try {
      await revokeMcpPersonalToken(id);
      loadOverview();
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : 'Could not revoke token.');
    } finally {
      setBusyConnectId(null);
    }
  };

  const handleDisconnectApp = async (clientId: string) => {
    if (readOnly || busyConnectId) return;
    setConnectError(null);
    setBusyConnectId(`app:${clientId}`);
    try {
      await revokeMcpConnectedApp(clientId);
      loadOverview();
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : 'Could not disconnect assistant.');
    } finally {
      setBusyConnectId(null);
    }
  };

  if (loading && !overview) {
    return (
      <section className="pf-card flex items-center gap-2 text-sm text-ink2" aria-label="MCP Hub">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading MCP Hub…
      </section>
    );
  }

  if (error || !overview) {
    return (
      <section className="pf-card" aria-label="MCP Hub">
        <p className="text-sm text-ink2">{error ?? 'MCP Hub unavailable.'}</p>
        <Button className="mt-2" variant="ghost" onClick={loadOverview}>
          Retry
        </Button>
      </section>
    );
  }

  const snippets = buildClientSnippets(overview.mcpUrl, newPlaintextPat ?? 'YOUR_LINEARBITS_PAT');
  const installers = buildOneClickInstallers(overview.mcpUrl);
  const activeSnippet = snippets.find((s) => s.id === snippetId) ?? snippets[0]!;

  return (
    <section
      className="pf-card flex flex-col gap-4"
      aria-label="LinearBits MCP Hub"
      data-testid="mcp-hub-section"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-75 text-ink">
            <Bot className="size-5" aria-hidden />
          </span>
          <div>
            <h3 className="pf-card__title heading-subSection">LinearBits MCP Hub</h3>
            <p className="pf-card__desc text-foreground-light">
              Connect external AI assistants (Claude, ChatGPT, Cursor, Codex) to LinearBits via
              OAuth 2.1 or Personal Access Tokens, attach external MCP servers to AI Coach, and test
              live calls in the Playground.
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1 rounded-lg border border-border-default bg-surface-75 p-1"
          role="tablist"
        >
          {(
            [
              { id: 'connect', label: 'Connect & Tokens', icon: KeyRound },
              {
                id: 'servers',
                label: `External Servers (${overview.externalServers.length})`,
                icon: Server,
              },
              { id: 'playground', label: 'Playground', icon: Terminal },
              { id: 'audit', label: 'Audit Log', icon: Activity },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border border-border-default bg-surface-100 text-ink shadow-xs'
                    : 'border border-transparent text-foreground-light hover:text-ink'
                }`}
              >
                <Icon className="size-3.5" aria-hidden />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'connect' ? (
        <div className="flex flex-col gap-5">
          {connectError ? (
            <p role="alert" className="text-xs text-bad">
              {connectError}
            </p>
          ) : null}
          {/* Endpoint + One-click client configs */}
          <div className="rounded-lg border border-border-default bg-surface-75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h4 className="heading-meta text-foreground-lighter">
                  Platform MCP Endpoint (Streamable HTTP)
                </h4>
                <code className="mt-1.5 block break-all rounded-md border border-border-control bg-field px-2.5 py-1.5 font-mono text-xs text-ink">
                  {overview.mcpUrl}
                </code>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <CopyButton value={overview.mcpUrl} label="Copy URL" />
                <a
                  href="/mcp"
                  className="inline-flex items-center rounded-md border border-border-control bg-control px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200"
                >
                  Public install guide
                </a>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {installers.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  title={item.hint}
                  {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="inline-flex items-center rounded-md border border-border-control bg-control px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200"
                >
                  {item.label}
                </a>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <div className="flex flex-wrap gap-1">
                {snippets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSnippetId(s.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      snippetId === s.id
                        ? 'border-border-default bg-surface-100 text-ink shadow-xs'
                        : 'border-transparent text-foreground-light hover:text-ink'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-foreground-light">
                {activeSnippet.description}
                {activeSnippet.filename ? (
                  <code className="ml-1.5 rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    {activeSnippet.filename}
                  </code>
                ) : null}
              </p>
              <div className="flex items-start gap-2">
                <pre className="min-w-0 flex-1 overflow-auto rounded-md border border-border-default bg-field p-3 font-mono text-[11px] leading-relaxed text-ink">
                  {activeSnippet.snippet}
                </pre>
                <CopyButton value={activeSnippet.snippet} label="Copy" />
              </div>
            </div>
          </div>

          {/* Connected OAuth apps */}
          <div className="flex flex-col gap-2">
            <h4 className="heading-meta text-foreground-lighter">
              Connected OAuth Assistants ({overview.connectedApps.length})
            </h4>
            {overview.connectedApps.length === 0 ? (
              <p className="text-xs text-foreground-lighter">No OAuth assistants connected yet.</p>
            ) : (
              <ul className="divide-y divide-border-muted rounded-lg border border-border-default bg-surface-100">
                {overview.connectedApps.map((app) => (
                  <li
                    key={app.clientId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-medium text-ink">
                        <span>{app.clientName}</span>
                        {app.clientKind === 'cimd' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border-brand bg-brand-200/40 px-2 py-0.5 text-[10px] text-good">
                            <ShieldCheck className="size-3" aria-hidden />
                            CIMD
                          </span>
                        ) : null}
                      </div>
                      <p className="text-foreground-light">{permissionSummary(app.scopes)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      disabled={readOnly || busyConnectId === `app:${app.clientId}`}
                      onClick={() => void handleDisconnectApp(app.clientId)}
                    >
                      Disconnect
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Scoped Personal Access Tokens */}
          <div className="flex flex-col gap-3">
            <h4 className="heading-meta text-foreground-lighter">
              Personal Access Tokens ({overview.personalTokens.length})
            </h4>
            {newPlaintextPat ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-brand bg-brand-200/30 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    Token created — copy it now. It will not be shown again.
                  </p>
                  <code className="mt-1.5 block overflow-x-auto whitespace-nowrap rounded border border-border-control bg-field px-2.5 py-1.5 font-mono text-ink">
                    {newPlaintextPat}
                  </code>
                </div>
                <CopyButton value={newPlaintextPat} label="Copy token" />
              </div>
            ) : null}

            {!readOnly ? (
              <form
                onSubmit={(e) => void handleCreatePat(e)}
                className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-75 p-3.5"
              >
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    aria-label="Personal access token name"
                    value={patName}
                    onChange={(e) => setPatName(e.target.value)}
                    placeholder="Token name (e.g. Cursor laptop)"
                    className="min-w-[12rem] flex-1 rounded-md border border-border-control bg-field px-3 py-1.5 text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
                  />
                  <select
                    aria-label="Personal access token expiration"
                    value={patDays}
                    onChange={(e) => setPatDays(Number(e.target.value))}
                    className="rounded-md border border-border-control bg-field px-2.5 py-1.5 text-xs text-ink focus:border-border-brand focus:outline-none"
                  >
                    <option value={30}>30 days</option>
                    <option value={90}>90 days</option>
                    <option value={365}>1 year</option>
                    <option value={0}>No expiry</option>
                  </select>
                  <Button type="submit" variant="primary" loading={patSaving}>
                    <Plus className="size-3.5" aria-hidden />
                    Create token
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {overview.scopeCatalog.map((sc) => {
                    const checked = patScopes.includes(sc.scope);
                    return (
                      <label
                        key={sc.scope}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-control bg-surface-100 px-2 py-1 text-[11px] text-ink transition-colors hover:border-border-control-hover"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setPatScopes((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) {
                                next.add(sc.scope);
                                if (sc.impliesRead) next.add(sc.impliesRead);
                              } else {
                                next.delete(sc.scope);
                                for (const item of overview.scopeCatalog) {
                                  if (item.impliesRead === sc.scope) next.delete(item.scope);
                                }
                              }
                              const order = overview.scopeCatalog.map((item) => item.scope);
                              return [...next].sort((a, b) => order.indexOf(a) - order.indexOf(b));
                            });
                          }}
                        />
                        <code className="font-mono">{sc.scope}</code>
                      </label>
                    );
                  })}
                </div>
                {patError ? (
                  <p role="alert" className="text-xs text-bad">
                    {patError}
                  </p>
                ) : null}
              </form>
            ) : null}

            {overview.personalTokens.length > 0 ? (
              <ul className="divide-y divide-border-muted rounded-lg border border-border-default bg-surface-100">
                {overview.personalTokens.map((tok) => (
                  <li
                    key={tok.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-ink">{tok.name}</span>{' '}
                      <code className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-foreground-light">
                        {tok.tokenPrefix}
                      </code>
                      <span className="mt-0.5 block text-foreground-lighter">
                        {permissionSummary(tok.scopes)}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      disabled={readOnly || busyConnectId === `pat:${tok.id}`}
                      onClick={() => void handleRevokePat(tok.id)}
                    >
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'servers' ? (
        <McpExternalServersPanel
          servers={overview.externalServers}
          readOnly={readOnly}
          onReloadOverview={loadOverview}
          onChanged={() => {
            setPlaygroundRefresh((n) => n + 1);
            loadOverview();
          }}
        />
      ) : null}

      {tab === 'playground' ? <McpPlaygroundPanel refreshKey={playgroundRefresh} /> : null}

      {tab === 'audit' ? (
        <McpAuditLogPanel entries={auditEntries} error={auditError} onRefresh={loadAudit} />
      ) : null}
    </section>
  );
}

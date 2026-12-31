import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIcon,
  BotIcon,
  KeyRoundIcon,
  Loader2Icon,
  PlusIcon,
  ServerIcon,
  ShieldCheckIcon,
  TerminalIcon,
} from 'lucide-react';
import { Tabs, tabPanelProps, type TabItem } from '@linearbits/sdk/ui';
import { Button } from '@linearbits/shared/ui/formControls';
import { replaceAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  createMcpPersonalToken,
  getMcpOverview,
  listMcpAuditLogs,
  revokeMcpConnectedApp,
  revokeMcpPersonalToken,
  type McpAuditEntry,
  type McpOverviewResponse,
} from '@/platform/api/mcpApi';
import { CopyButton, McpClientSetup } from './McpClientSetup';
import { permissionSummary } from './mcpPermissions';
import { McpPlaygroundPanel } from './McpPlaygroundPanel';
import { McpAuditLogPanel, McpExternalServersPanel } from './McpServersAndAudit';

const HUB_TABS = ['connect', 'servers', 'playground', 'audit'] as const;
type HubTab = (typeof HUB_TABS)[number];

/** The profile page runs without React Router, so the tab reads and writes the address itself. */
function readHubTab(): HubTab {
  const asked = new URLSearchParams(window.location.search).get('mcp');
  return HUB_TABS.find((id) => id === asked) ?? 'connect';
}

function watchHubTab(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  const unsubscribe = subscribeAppUrl(onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    unsubscribe();
  };
}

function openHubTab(tab: HubTab): void {
  const url = new URL(window.location.href);
  if (tab === 'connect') url.searchParams.delete('mcp');
  else url.searchParams.set('mcp', tab);
  replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
}

function tokenExpiry(expiresAt: string): string {
  const at = new Date(expiresAt);
  if (Number.isNaN(at.getTime())) return 'Expiry unknown';
  return `${at.getTime() <= Date.now() ? 'Expired' : 'Expires'} ${at.toLocaleDateString()}`;
}

export function McpHubSection({ readOnly = false }: { readOnly?: boolean }) {
  const tab = useSyncExternalStore(watchHubTab, readHubTab);
  const [overview, setOverview] = useState<McpOverviewResponse | null>(null);
  const [auditEntries, setAuditEntries] = useState<McpAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playgroundRefresh, setPlaygroundRefresh] = useState(0);

  // New PAT form
  const [patName, setPatName] = useState('');
  const [patDays, setPatDays] = useState(90);
  const [patScopes, setPatScopes] = useState<string[]>(['learn:read', 'workspace:read']);
  const [patSaving, setPatSaving] = useState(false);
  const [newPlaintextPat, setNewPlaintextPat] = useState<string | null>(null);
  const [patError, setPatError] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [busyConnectId, setBusyConnectId] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const overviewSeqRef = useRef(0);
  const auditSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      overviewSeqRef.current += 1;
      auditSeqRef.current += 1;
    };
  }, []);

  const loadOverview = useCallback(() => {
    const seq = ++overviewSeqRef.current;
    setLoading(true);
    setError(null);
    getMcpOverview()
      .then((res) => {
        if (!mountedRef.current || seq !== overviewSeqRef.current) return;
        setOverview(res);
        if (res.supportedScopes.length) {
          setPatScopes((prev) => {
            const valid = prev.filter((s) => res.supportedScopes.includes(s));
            return valid.length ? valid : [res.supportedScopes[0]!];
          });
        }
      })
      .catch((e) => {
        if (!mountedRef.current || seq !== overviewSeqRef.current) return;
        setError(e instanceof Error ? e.message : 'Could not load MCP Hub.');
      })
      .finally(() => {
        if (!mountedRef.current || seq !== overviewSeqRef.current) return;
        setLoading(false);
      });
  }, []);

  const loadAudit = useCallback(() => {
    const seq = ++auditSeqRef.current;
    setAuditError(null);
    setAuditLoading(true);
    listMcpAuditLogs(50)
      .then((res) => {
        if (!mountedRef.current || seq !== auditSeqRef.current) return;
        setAuditEntries(res.entries ?? []);
      })
      .catch((e) => {
        if (!mountedRef.current || seq !== auditSeqRef.current) return;
        setAuditEntries([]);
        setAuditError(e instanceof Error ? e.message : 'Could not load audit log.');
      })
      .finally(() => {
        if (!mountedRef.current || seq !== auditSeqRef.current) return;
        setAuditLoading(false);
      });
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
    const trimmedName = patName.trim();
    if (!trimmedName) {
      setPatError('Enter a token name.');
      return;
    }
    if (patScopes.length === 0) {
      setPatError('Select at least one permission scope.');
      return;
    }
    setPatError(null);
    setNewPlaintextPat(null);
    setPatSaving(true);
    try {
      const res = await createMcpPersonalToken({
        name: trimmedName,
        scopes: patScopes,
        expiresInDays: patDays,
      });
      if (!mountedRef.current) return;
      setNewPlaintextPat(res.plaintext);
      setPatName('');
      loadOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setPatError(err instanceof Error ? err.message : 'Could not create token.');
    } finally {
      if (mountedRef.current) setPatSaving(false);
    }
  };

  const handleRevokePat = async (id: string, name: string) => {
    if (readOnly || busyConnectId) return;
    const confirmed = await requestConfirm({
      title: `Revoke “${name}”?`,
      body: 'Anything that signs in with this token stops working right away. This cannot be undone.',
      confirmLabel: 'Revoke token',
    });
    if (!confirmed) return;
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

  const handleDisconnectApp = async (clientId: string, name: string) => {
    if (readOnly || busyConnectId) return;
    const confirmed = await requestConfirm({
      title: `Disconnect ${name}?`,
      body: `${name} loses access to your account and has to be connected again.`,
      confirmLabel: 'Disconnect',
    });
    if (!confirmed) return;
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
        <Loader2Icon className="size-4 animate-spin" aria-hidden />
        Loading MCP Hub…
      </section>
    );
  }

  if (!overview) {
    return (
      <section className="pf-card" aria-label="MCP Hub">
        <p className="text-sm text-ink2">{error ?? 'MCP Hub unavailable.'}</p>
        <Button className="mt-2" variant="ghost" onClick={loadOverview}>
          Retry
        </Button>
      </section>
    );
  }

  const tabs: readonly TabItem<HubTab>[] = [
    {
      id: 'connect',
      label: 'Connect & Tokens',
      icon: <KeyRoundIcon className="size-3.5" aria-hidden />,
    },
    {
      id: 'servers',
      label: `External Servers (${overview.externalServers.length})`,
      icon: <ServerIcon className="size-3.5" aria-hidden />,
    },
    {
      id: 'playground',
      label: 'Playground',
      icon: <TerminalIcon className="size-3.5" aria-hidden />,
    },
    { id: 'audit', label: 'Audit Log', icon: <ActivityIcon className="size-3.5" aria-hidden /> },
  ];

  return (
    <section
      className="pf-card flex flex-col gap-4"
      aria-label="LinearBits MCP Hub"
      data-testid="mcp-hub-section"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-75 text-ink">
            <BotIcon className="size-5" aria-hidden />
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

        <Tabs
          idPrefix="mcp-hub"
          aria-label="MCP hub sections"
          items={tabs}
          value={tab}
          onChange={openHubTab}
        />
      </div>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-bad">
          <span>{error}</span>
          <Button variant="ghost" onClick={loadOverview}>
            Retry
          </Button>
        </div>
      ) : null}

      <div {...tabPanelProps('mcp-hub', tab)}>
        {tab === 'connect' ? (
          <div className="flex flex-col gap-5">
            {connectError ? (
              <p role="alert" className="text-xs text-bad">
                {connectError}
              </p>
            ) : null}
            <McpClientSetup
              mcpUrl={overview.mcpUrl}
              token={newPlaintextPat ?? undefined}
              aside={
                <a
                  href="/mcp"
                  className="inline-flex items-center rounded-md border border-border-control bg-control px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200"
                >
                  Public install guide
                </a>
              }
            />

            {/* Connected OAuth apps */}
            <div className="flex flex-col gap-2">
              <h4 className="heading-meta text-foreground-lighter">
                Connected OAuth Assistants ({overview.connectedApps.length})
              </h4>
              {overview.connectedApps.length === 0 ? (
                <p className="text-xs text-foreground-lighter">
                  No OAuth assistants connected yet.
                </p>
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
                            <span className="inline-flex items-center gap-1 rounded-full border border-border-brand bg-brand-200/40 px-2 py-0.5 text-[12px] text-good">
                              <ShieldCheckIcon className="size-3" aria-hidden />
                              CIMD
                            </span>
                          ) : null}
                        </div>
                        <p className="text-foreground-light">{permissionSummary(app.scopes)}</p>
                      </div>
                      <Button
                        variant="ghost"
                        disabled={readOnly || busyConnectId === `app:${app.clientId}`}
                        aria-label={`Disconnect ${app.clientName}`}
                        onClick={() => void handleDisconnectApp(app.clientId, app.clientName)}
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
                      <PlusIcon className="size-3.5" aria-hidden />
                      Create token
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {overview.scopeCatalog.map((sc) => {
                      const checked = patScopes.includes(sc.scope);
                      return (
                        <label
                          key={sc.scope}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-control bg-surface-100 px-2 py-1 text-[12px] text-ink transition-colors hover:border-border-control-hover"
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
                                return [...next].sort(
                                  (a, b) => order.indexOf(a) - order.indexOf(b),
                                );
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
                        <code className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[12px] text-foreground-light">
                          {tok.tokenPrefix}
                        </code>
                        <span className="mt-0.5 block text-foreground-lighter">
                          {permissionSummary(tok.scopes)} ·{' '}
                          {tok.expiresAt ? tokenExpiry(tok.expiresAt) : 'No expiry'}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        disabled={readOnly || busyConnectId === `pat:${tok.id}`}
                        aria-label={`Revoke ${tok.name}`}
                        onClick={() => void handleRevokePat(tok.id, tok.name)}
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
          <McpAuditLogPanel
            entries={auditEntries}
            loading={auditLoading}
            error={auditError}
            onRefresh={loadAudit}
          />
        ) : null}
      </div>
    </section>
  );
}

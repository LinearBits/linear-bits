import { useMemo } from 'react';
import { BotIcon, KeyRoundIcon, ShieldCheckIcon, TerminalIcon } from 'lucide-react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { appOrigin } from '@/lib/env';
import { breadcrumbNode, webPageNode } from '@/lib/seo';
import { getMcpServerCard } from '@/platform/api/mcpApi';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { McpClientSetup } from './McpClientSetup';
import { DEFAULT_MCP_SCOPE_CATALOG, LINEAR_MCP_REPO_URL } from './mcpPermissions';

const FALLBACK_TOOLS_BY_SCOPE: ReadonlyArray<{ scope: string; tools: readonly string[] }> = [
  { scope: 'profile:read', tools: ['get_my_profile'] },
  {
    scope: 'learn:read',
    tools: [
      'search',
      'fetch',
      'search_learning',
      'get_learning_progress',
      'get_course_evidence',
      'get_course_overview',
      'get_lesson',
      'get_problem',
      'get_problem_solutions',
      'get_skill_mastery',
      'list_study_plans',
      'get_study_plan',
      'list_credentials',
    ],
  },
  { scope: 'learn:write', tools: ['save_problem_bookmark', 'create_study_plan'] },
  {
    scope: 'workspace:read',
    tools: [
      'search_workspace',
      'list_canvases',
      'get_canvas',
      'list_bookings',
      'get_availability',
      'list_tickets',
    ],
  },
  { scope: 'workspace:write', tools: ['create_canvas', 'append_canvas_note'] },
  {
    scope: 'erp:read',
    tools: [
      'list_erp_workspaces',
      'search_erp',
      'list_erp_entities',
      'describe_erp_entity',
      'list_erp_records',
      'get_erp_record',
    ],
  },
  { scope: 'erp:write', tools: ['create_erp_record', 'update_erp_record'] },
  {
    scope: 'jobs:read',
    tools: [
      'search_jobs',
      'get_job',
      'list_matches',
      'list_applications',
      'get_application',
      'get_pipeline_summary',
      'get_preferences',
      'get_credits',
      'get_setup_status',
      'list_unread_mail',
      'list_resumes',
      'get_resume',
      'list_cover_letters',
      'list_answers',
      'list_contacts',
      'get_contact',
      'list_application_timeline',
      'list_application_reminders',
    ],
  },
  {
    scope: 'jobs:write',
    tools: [
      'save_job',
      'decide_match',
      'set_autopilot',
      'update_application_note',
      'create_application',
      'update_application',
      'log_follow_up',
      'create_contact',
      'update_contact',
      'log_contact_touch',
      'create_application_timeline_event',
      'create_application_reminder',
    ],
  },
];

const EXAMPLE_REQUESTS = [
  'When am I free next week? Give me three times to offer.',
  'What should I study next?',
  'Which skills am I weakest at?',
  'Which job applications need a follow-up?',
];

export function McpLandingPage() {
  const { goHome } = useWorkspaceNavigation();
  const cardQuery = useAccountQuery(
    accountQuery(['mcp', 'server-card'], () => getMcpServerCard(), { staleTime: 5 * 60_000 }),
  );
  const card = cardQuery.data?.name ? cardQuery.data : null;

  useSeoRoute('mcp', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'MCP Server', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'MCP Server', path: route.path }]),
  ]);

  useAppHeader({
    title: 'MCP Server',
    onBack: goHome,
    backLabel: 'Back to home',
  });

  const mcpUrl = useMemo(() => {
    const fromCard = card?.remotes?.find((r) => r.type === 'streamable-http')?.url;
    if (fromCard) return fromCard;
    return `${appOrigin()}/api/mcp`;
  }, [card]);

  const scopes = card?.scopes?.length ? card.scopes : DEFAULT_MCP_SCOPE_CATALOG;

  const groupedTools = useMemo(() => {
    if (card?.tools?.length) {
      const map = new Map<
        string,
        Array<{ name: string; description: string; readOnly: boolean }>
      >();
      for (const tool of card.tools) {
        const key = tool.scope || 'learn:read';
        const list = map.get(key) ?? [];
        if (!list.some((item) => item.name === tool.name)) {
          list.push({
            name: tool.name,
            description: tool.description,
            readOnly: Boolean(tool.annotations?.readOnlyHint),
          });
        }
        map.set(key, list);
      }
      return map;
    }
    const map = new Map<string, Array<{ name: string; description: string; readOnly: boolean }>>();
    for (const group of FALLBACK_TOOLS_BY_SCOPE) {
      const readOnly = !group.scope.endsWith(':write');
      map.set(
        group.scope,
        group.tools.map((name) => ({ name, description: '', readOnly })),
      );
    }
    return map;
  }, [card]);

  return (
    <div
      className="flex h-full w-full flex-col overflow-clip bg-studio text-foreground"
      data-surface="mcp"
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-16">
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Connect LinearBits to your AI assistant
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-foreground-light sm:text-base">
              Pick your assistant, sign in to LinearBits and choose what it can access. You don’t
              need an API key.
            </p>
          </header>

          <section
            aria-labelledby="mcp-clients-heading"
            className="flex flex-col gap-4 rounded-xl border border-border-default bg-surface-100 p-6 shadow-theme-sm"
          >
            <h2 id="mcp-clients-heading" className="text-lg font-semibold text-ink">
              Pick your assistant
            </h2>
            <McpClientSetup mcpUrl={mcpUrl} />
            <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border-muted pt-4 text-xs font-medium">
              <a
                href="/profile#integrations"
                className="inline-flex items-center gap-1.5 text-ink underline-offset-4 hover:underline"
              >
                <KeyRoundIcon className="size-3.5" aria-hidden />
                Manage connections and tokens
              </a>
              <a
                href={LINEAR_MCP_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-ink underline-offset-4 hover:underline"
              >
                <TerminalIcon className="size-3.5" aria-hidden />
                Setup guide on GitHub
              </a>
            </div>
          </section>

          <section
            aria-labelledby="mcp-try-heading"
            className="flex flex-col gap-3 rounded-xl border border-border-default bg-surface-100 p-6 shadow-theme-sm"
          >
            <h2 id="mcp-try-heading" className="text-lg font-semibold text-ink">
              Then try asking
            </h2>
            <ul className="grid gap-2 text-sm text-ink md:grid-cols-2">
              {EXAMPLE_REQUESTS.map((request) => (
                <li
                  key={request}
                  className="flex items-start gap-2 rounded-lg border border-border-default bg-surface-75 p-3"
                >
                  <BotIcon className="mt-0.5 size-4 shrink-0 text-foreground-light" aria-hidden />
                  {request}
                </li>
              ))}
            </ul>
          </section>

          {/* Scopes & tools catalog */}
          <section
            aria-labelledby="mcp-scopes-heading"
            className="flex flex-col gap-4 rounded-xl border border-border-default bg-surface-100 p-6 shadow-theme-sm"
          >
            <div>
              <h2 id="mcp-scopes-heading" className="text-lg font-semibold text-ink">
                Permissions and tools
              </h2>
              <p className="text-xs text-foreground-light">
                Every tool, resource, and prompt is strictly gated by OAuth / PAT scopes and your
                account entitlements. Read-only tools are annotated with{' '}
                <code className="font-mono">readOnlyHint</code>; writes require opt-in consent.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {scopes.map((sc) => {
                const tools = groupedTools.get(sc.scope) ?? [];
                return (
                  <article
                    key={sc.scope}
                    className="flex flex-col gap-2 rounded-lg border border-border-default bg-surface-75 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-ink">{sc.label}</h3>
                        <code className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink">
                          {sc.scope}
                        </code>
                      </div>
                      <span className="rounded-full border border-border-muted bg-surface-100 px-2 py-0.5 text-[10px] font-medium text-foreground-light">
                        {sc.isWrite ? 'Write (opt-in)' : 'Read-only'}
                      </span>
                    </div>
                    <p className="text-xs text-foreground-light">{sc.detail}</p>
                    {tools.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {tools.map((t, idx) => (
                          <code
                            key={`${t.name}-${idx}`}
                            title={t.description || t.name}
                            className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink"
                          >
                            {t.name}
                          </code>
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>

            {card?.resources?.length || card?.resourceTemplates?.length || card?.prompts?.length ? (
              <div className="grid gap-3 border-t border-border-muted pt-4 md:grid-cols-2">
                {card.resources?.length || card.resourceTemplates?.length ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-border-default bg-surface-75 p-4">
                    <h3 className="text-sm font-semibold text-ink">Resources & templates</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(card.resources ?? []).map((r) => (
                        <code
                          key={r.uri}
                          title={r.description || r.title || r.name}
                          className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink"
                        >
                          {r.uri}
                        </code>
                      ))}
                      {(card.resourceTemplates ?? []).map((tpl) => (
                        <code
                          key={tpl.uriTemplate}
                          title={tpl.description || tpl.title || tpl.name}
                          className="rounded border border-dashed border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-foreground-light"
                        >
                          {tpl.uriTemplate}
                        </code>
                      ))}
                    </div>
                  </div>
                ) : null}
                {card.prompts?.length ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-border-default bg-surface-75 p-4">
                    <h3 className="text-sm font-semibold text-ink">Guided prompts</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {card.prompts.map((pr) => (
                        <code
                          key={pr.name}
                          title={pr.description || pr.title || pr.name}
                          className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink"
                        >
                          {pr.name}
                        </code>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Security & discovery metadata */}
          <section
            aria-labelledby="mcp-security-heading"
            className="flex flex-col gap-3 rounded-xl border border-border-default bg-surface-100 p-6 shadow-theme-sm"
          >
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="size-5 text-good" aria-hidden />
              <h2 id="mcp-security-heading" className="text-lg font-semibold text-ink">
                Security, privacy & machine-readable discovery
              </h2>
            </div>
            <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-foreground-light">
              <li>
                OAuth 2.1 with PKCE S256, Dynamic Client Registration (DCR), Client ID Metadata
                Documents (CIMD), and rotating refresh tokens with reuse revocation.
              </li>
              <li>
                Bearer-only transport — cookies are never accepted on{' '}
                <code className="font-mono">/api/mcp</code>, hidden judge test suites are never
                returned (<code className="font-mono">get_problem</code> and{' '}
                <code className="font-mono">get_problem_solutions</code> return Python solutions on
                the Free plan; Go, Java, and TypeScript need Pro), and every call is logged to your
                personal MCP Audit Log without storing sensitive payloads.
              </li>
              <li>
                Revoke any connected assistant or Personal Access Token instantaneously from{' '}
                <a href="/profile#integrations" className="text-ink underline underline-offset-4">
                  Profile → Integrations → LinearBits MCP Hub
                </a>
                .
              </li>
            </ul>
            <p className="text-xs text-foreground-light">
              Registry ID{' '}
              <code className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-ink">
                {card?.name ?? 'com.linearbits/linearbits'}
              </code>
              , version {card?.version ?? '2.2.0'}
            </p>
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              <a
                href="/.well-known/mcp/server-card.json"
                className="text-ink underline underline-offset-4"
              >
                Server Card JSON
              </a>
              <a
                href="/.well-known/oauth-protected-resource/api/mcp"
                className="text-ink underline underline-offset-4"
              >
                OAuth Protected Resource Metadata
              </a>
              <a
                href="/.well-known/oauth-authorization-server"
                className="text-ink underline underline-offset-4"
              >
                OAuth Authorization Server Metadata
              </a>
              <a href="/privacy" className="text-ink underline underline-offset-4">
                Privacy Policy
              </a>
              <a href="/terms" className="text-ink underline underline-offset-4">
                Terms of Service
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

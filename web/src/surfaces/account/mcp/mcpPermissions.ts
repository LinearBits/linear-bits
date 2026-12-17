import type { McpScopeInfo } from '@/platform/api/mcpApi';

export const DEFAULT_MCP_SCOPE_CATALOG: readonly McpScopeInfo[] = [
  {
    scope: 'learn:read',
    label: 'Read Learn',
    detail:
      'Search and read courses, lessons, problems, articles, study plans, learning progress, and earned credentials.',
    category: 'Learn',
    isWrite: false,
  },
  {
    scope: 'learn:write',
    label: 'Write Learn',
    detail: 'Create study plans and bookmark or unbookmark problems.',
    category: 'Learn',
    isWrite: true,
    impliesRead: 'learn:read',
  },
  {
    scope: 'workspace:read',
    label: 'Read Workspace',
    detail:
      'Search and inspect study canvases, rooms, interviews, bookings, and support tickets.',
    category: 'Workspace',
    isWrite: false,
  },
  {
    scope: 'workspace:write',
    label: 'Write Workspace',
    detail: 'Create study canvases and append notes to canvases.',
    category: 'Workspace',
    isWrite: true,
    impliesRead: 'workspace:read',
  },
  {
    scope: 'erp:read',
    label: 'Read ERP',
    detail:
      'List verified ERP workspaces and search records visible to your company roles. Requires a verified email.',
    category: 'ERP',
    isWrite: false,
  },
  {
    scope: 'jobs:read',
    label: 'Read Jobs',
    detail:
      'Search jobs and read matches, applications, follow-ups, résumés, cover letters, preferences, credits, and unread mail summaries.',
    category: 'Jobs',
    isWrite: false,
  },
  {
    scope: 'jobs:write',
    label: 'Act in Jobs',
    detail:
      'Save jobs, approve or decline matches (starts AI Apply and spends one credit), pause or resume matching, and update application notes.',
    category: 'Jobs',
    isWrite: true,
    impliesRead: 'jobs:read',
  },
];

export const ASSISTANT_CONNECTORS = [
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/settings/connectors' },
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/#settings/Connectors' },
] as const;

export function permissionSummary(scopes: readonly string[]): string {
  return (
    scopes
      .map(
        (scope) =>
          DEFAULT_MCP_SCOPE_CATALOG.find((item) => item.scope === scope)?.label ?? scope,
      )
      .join(' · ') || 'No permissions reported'
  );
}

export function permissionChoices(
  scope: string,
  supported: readonly string[] = ['learn:read', 'workspace:read', 'jobs:read', 'jobs:write'],
) {
  const requested = new Set(scope.trim().split(/\s+/).filter(Boolean));
  for (const entry of DEFAULT_MCP_SCOPE_CATALOG) {
    if (entry.impliesRead && requested.has(entry.scope)) {
      requested.add(entry.impliesRead);
    }
  }
  const known = DEFAULT_MCP_SCOPE_CATALOG.filter((p) =>
    requested.size ? requested.has(p.scope) : !p.isWrite,
  );
  if (requested.size && known.length !== requested.size) return null;
  const choices = known.filter(
    (p) => supported.includes(p.scope) && (!p.impliesRead || supported.includes(p.impliesRead)),
  );
  if (!choices.length) return null;
  const unavailable = requested.size ? known.filter((p) => !choices.includes(p)) : [];
  return { choices, unavailable };
}

export interface ClientSnippet {
  id: string;
  label: string;
  description: string;
  kind: 'oauth' | 'pat' | 'cli';
  snippet: string;
  filename?: string;
}

export function buildClientSnippets(mcpUrl: string, patPlaceholder = 'YOUR_LINEARBITS_PAT'): ClientSnippet[] {
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      description: 'Add LinearBits as a remote HTTP MCP server in Claude Code CLI.',
      kind: 'cli',
      snippet: `claude mcp add --transport http linearbits ${mcpUrl}`,
    },
    {
      id: 'codex',
      label: 'Codex CLI',
      description: 'Add LinearBits to ~/.codex/config.toml using a scoped Personal Access Token.',
      kind: 'pat',
      filename: '~/.codex/config.toml',
      snippet: `[mcp_servers.linearbits]\nurl = "${mcpUrl}"\nbearer_token_env_var = "LINEARBITS_MCP_TOKEN"\n# export LINEARBITS_MCP_TOKEN="${patPlaceholder}"`,
    },
    {
      id: 'cursor',
      label: 'Cursor',
      description: 'Paste into .cursor/mcp.json (or global ~/.cursor/mcp.json).',
      kind: 'pat',
      filename: '.cursor/mcp.json',
      snippet: JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              url: mcpUrl,
              headers: {
                Authorization: `Bearer ${patPlaceholder}`,
              },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'vscode',
      label: 'VS Code',
      description: 'Paste into .vscode/mcp.json for Copilot Chat / MCP.',
      kind: 'pat',
      filename: '.vscode/mcp.json',
      snippet: JSON.stringify(
        {
          servers: {
            linearbits: {
              type: 'http',
              url: mcpUrl,
              headers: {
                Authorization: `Bearer ${patPlaceholder}`,
              },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'claude-desktop',
      label: 'Claude / ChatGPT',
      description: 'Paste the MCP server URL into Custom Connectors to sign in with OAuth 2.1 + PKCE.',
      kind: 'oauth',
      snippet: mcpUrl,
    },
  ];
}

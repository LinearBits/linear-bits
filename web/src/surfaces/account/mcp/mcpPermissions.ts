import type { McpScopeInfo } from '@/platform/api/mcpApi';

export const DEFAULT_MCP_SCOPE_CATALOG: readonly McpScopeInfo[] = [
  {
    scope: 'learn:read',
    label: 'Read Learn',
    detail:
      'Search and read courses, lessons, problems, articles, study plans, learning progress, skill mastery, and earned credentials.',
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
    detail: 'Search and inspect study canvases, rooms, interviews, bookings, and support tickets.',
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

const PASSTHROUGH_OAUTH_SCOPES = new Set([
  'openid',
  'profile',
  'email',
  'offline_access',
  'mcp',
  'mcp:tools',
  'claudeai',
]);

export const LINEAR_MCP_REPO_URL = 'https://github.com/LinearBits/linear-mcp';
export const LINEAR_MCP_BUNDLE_URL = `${LINEAR_MCP_REPO_URL}/releases/latest/download/linearbits.mcpb`;

export const ASSISTANT_CONNECTORS = [
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/settings/connectors' },
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/#settings/Connectors' },
] as const;

export interface OneClickInstaller {
  id: string;
  label: string;
  url: string;
  external: boolean;
  hint: string;
}

function encodeBase64Utf8(value: string): string {
  if (typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  }
  return '';
}

export function buildCursorDeeplink(mcpUrl: string): string {
  const config = encodeBase64Utf8(JSON.stringify({ url: mcpUrl }));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=linearbits&config=${encodeURIComponent(config)}`;
}

export function buildVSCodeDeeplink(mcpUrl: string, insiders = false): string {
  const scheme = insiders ? 'vscode-insiders' : 'vscode';
  const payload = JSON.stringify({ name: 'linearbits', type: 'http', url: mcpUrl });
  return `${scheme}:mcp/install?${encodeURIComponent(payload)}`;
}

export function buildOneClickInstallers(mcpUrl: string): OneClickInstaller[] {
  return [
    {
      id: 'cursor',
      label: 'Install in Cursor',
      url: buildCursorDeeplink(mcpUrl),
      external: false,
      hint: 'Opens Cursor and registers LinearBits over OAuth 2.1 Streamable HTTP.',
    },
    {
      id: 'vscode',
      label: 'Install in VS Code',
      url: buildVSCodeDeeplink(mcpUrl, false),
      external: false,
      hint: 'Opens VS Code and adds LinearBits to your MCP servers list.',
    },
    {
      id: 'vscode-insiders',
      label: 'VS Code Insiders',
      url: buildVSCodeDeeplink(mcpUrl, true),
      external: false,
      hint: 'Opens VS Code Insiders and adds LinearBits.',
    },
    {
      id: 'claude',
      label: 'Open Claude',
      url: 'https://claude.ai/settings/connectors',
      external: true,
      hint: 'Add LinearBits under Settings → Connectors with OAuth 2.1.',
    },
    {
      id: 'chatgpt',
      label: 'Open ChatGPT',
      url: 'https://chatgpt.com/#settings/Connectors',
      external: true,
      hint: 'Add LinearBits as a Custom Connector (supports search & fetch).',
    },
    {
      id: 'mcpb',
      label: 'Claude Desktop (.mcpb)',
      url: LINEAR_MCP_BUNDLE_URL,
      external: true,
      hint: 'Download the signed one-click Claude Desktop extension bundle.',
    },
  ];
}

export function permissionSummary(scopes: readonly string[]): string {
  return (
    scopes
      .map(
        (scope) => DEFAULT_MCP_SCOPE_CATALOG.find((item) => item.scope === scope)?.label ?? scope,
      )
      .join(' · ') || 'No permissions reported'
  );
}

export function permissionChoices(
  scope: string,
  supported: readonly string[] = ['learn:read', 'workspace:read', 'jobs:read', 'jobs:write'],
) {
  const requested = new Set(
    scope
      .trim()
      .split(/\s+/)
      .filter((s) => Boolean(s) && !PASSTHROUGH_OAUTH_SCOPES.has(s)),
  );
  for (const entry of DEFAULT_MCP_SCOPE_CATALOG) {
    if (entry.impliesRead && requested.has(entry.scope)) {
      requested.add(entry.impliesRead);
    }
  }
  const known = requested.size
    ? DEFAULT_MCP_SCOPE_CATALOG.filter((p) => requested.has(p.scope))
    : [...DEFAULT_MCP_SCOPE_CATALOG];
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

export function buildClientSnippets(
  mcpUrl: string,
  patPlaceholder = 'YOUR_LINEARBITS_PAT',
): ClientSnippet[] {
  const hasRealPat = patPlaceholder !== 'YOUR_LINEARBITS_PAT';
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      description:
        'Connect directly via OAuth 2.1 HTTP transport, or install the full LinearBits plugin & skill pack.',
      kind: 'cli',
      snippet: `# Streamable HTTP (OAuth 2.1)\nclaude mcp add --transport http linearbits ${mcpUrl}\n\n# Or install the Claude Code plugin + skill\nclaude plugin marketplace add LinearBits/linear-mcp\nclaude plugin install linearbits@linearbits`,
    },
    {
      id: 'universal-cli',
      label: 'Auto-Install CLI',
      description:
        'Auto-detect and configure Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Codex, Gemini CLI, Antigravity, Zed, and Cline in one command.',
      kind: 'cli',
      snippet: hasRealPat
        ? `LINEARBITS_MCP_TOKEN="${patPlaceholder}" npx -y @linearbits/mcp install`
        : `npx -y @linearbits/mcp install`,
    },
    {
      id: 'cursor',
      label: 'Cursor',
      description:
        'Paste into .cursor/mcp.json (or ~/.cursor/mcp.json). Omit headers to sign in automatically with OAuth 2.1.',
      kind: hasRealPat ? 'pat' : 'oauth',
      filename: '.cursor/mcp.json',
      snippet: JSON.stringify(
        {
          mcpServers: {
            linearbits: hasRealPat
              ? {
                  url: mcpUrl,
                  headers: { Authorization: `Bearer ${patPlaceholder}` },
                }
              : {
                  url: mcpUrl,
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
      description:
        'Paste into .vscode/mcp.json for GitHub Copilot Chat. VS Code handles OAuth 2.1 automatically.',
      kind: hasRealPat ? 'pat' : 'oauth',
      filename: '.vscode/mcp.json',
      snippet: JSON.stringify(
        {
          servers: {
            linearbits: hasRealPat
              ? {
                  type: 'http',
                  url: mcpUrl,
                  headers: { Authorization: `Bearer ${patPlaceholder}` },
                }
              : {
                  type: 'http',
                  url: mcpUrl,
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
      description:
        'Paste the URL in Claude or ChatGPT Custom Connectors (OAuth 2.1 + PKCE), or add the stdio bridge to claude_desktop_config.json.',
      kind: 'oauth',
      filename: 'claude_desktop_config.json',
      snippet: `# Web & Desktop Custom Connectors (Claude.ai & ChatGPT)\n${mcpUrl}\n\n# Or Claude Desktop local stdio bridge (claude_desktop_config.json)\n${JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              command: 'npx',
              args: ['-y', '@linearbits/mcp'],
              ...(hasRealPat ? { env: { LINEARBITS_MCP_TOKEN: patPlaceholder } } : {}),
            },
          },
        },
        null,
        2,
      )}`,
    },
    {
      id: 'codex',
      label: 'Codex CLI',
      description:
        'Register via CLI (OAuth 2.1) or add a bearer token entry to ~/.codex/config.toml.',
      kind: 'cli',
      filename: '~/.codex/config.toml',
      snippet: `# OAuth 2.1 via CLI\ncodex mcp add linearbits --url ${mcpUrl}\n\n# Or PAT in ~/.codex/config.toml\n[mcp_servers.linearbits]\nurl = "${mcpUrl}"\nbearer_token_env_var = "LINEARBITS_MCP_TOKEN"\n# export LINEARBITS_MCP_TOKEN="${patPlaceholder}"`,
    },
    {
      id: 'gemini-cli',
      label: 'Gemini CLI',
      description:
        'Install the official Gemini CLI extension or add LinearBits to ~/.gemini/settings.json (uses httpUrl).',
      kind: 'cli',
      filename: '~/.gemini/settings.json',
      snippet: `# Install official Gemini CLI extension\ngemini extensions install ${LINEAR_MCP_REPO_URL}\n\n# Or add to ~/.gemini/settings.json\n${JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              httpUrl: mcpUrl,
              ...(hasRealPat ? { headers: { Authorization: `Bearer ${patPlaceholder}` } } : {}),
            },
          },
        },
        null,
        2,
      )}`,
    },
    {
      id: 'antigravity',
      label: 'Antigravity',
      description:
        'Add LinearBits to ~/.gemini/antigravity/mcp_config.json (or install the Antigravity plugin from linear-mcp).',
      kind: hasRealPat ? 'pat' : 'oauth',
      filename: '~/.gemini/antigravity/mcp_config.json',
      snippet: JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              serverUrl: mcpUrl,
              ...(hasRealPat ? { headers: { Authorization: `Bearer ${patPlaceholder}` } } : {}),
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'windsurf',
      label: 'Windsurf',
      description: 'Paste into ~/.codeium/windsurf/mcp_config.json.',
      kind: hasRealPat ? 'pat' : 'oauth',
      filename: '~/.codeium/windsurf/mcp_config.json',
      snippet: JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              serverUrl: mcpUrl,
              ...(hasRealPat ? { headers: { Authorization: `Bearer ${patPlaceholder}` } } : {}),
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'zed',
      label: 'Zed',
      description: 'Add LinearBits under context_servers in Zed settings.json.',
      kind: 'cli',
      filename: '~/.config/zed/settings.json',
      snippet: JSON.stringify(
        {
          context_servers: {
            linearbits: {
              command: {
                path: 'npx',
                args: ['-y', '@linearbits/mcp'],
                ...(hasRealPat ? { env: { LINEARBITS_MCP_TOKEN: patPlaceholder } } : {}),
              },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'cline',
      label: 'Cline / Roo Code',
      description: 'Add LinearBits as a Streamable HTTP server in cline_mcp_settings.json.',
      kind: hasRealPat ? 'pat' : 'oauth',
      filename: 'cline_mcp_settings.json',
      snippet: JSON.stringify(
        {
          mcpServers: {
            linearbits: {
              type: 'streamableHttp',
              url: mcpUrl,
              ...(hasRealPat ? { headers: { Authorization: `Bearer ${patPlaceholder}` } } : {}),
            },
          },
        },
        null,
        2,
      ),
    },
  ];
}

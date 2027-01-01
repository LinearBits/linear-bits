import type { McpScopeInfo } from '@/platform/api/mcpApi';

export const DEFAULT_MCP_SCOPE_CATALOG: readonly McpScopeInfo[] = [
  {
    scope: 'profile:read',
    label: 'Read Profile',
    detail:
      'Read your LinearBits account profile (name, email, verification status, account ID, roles, plan, entitlements, and safe preferences). Also unlocks contact details on get_resume when paired with jobs:read.',
    category: 'Account',
    isWrite: false,
  },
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
    detail:
      'Search and inspect study canvases, rooms, interviews, bookings, open booking times, and support tickets.',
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
      'List verified ERP workspaces, browse enabled entities and schemas, search records, and inspect records visible to your company roles. Requires a verified email.',
    category: 'ERP',
    isWrite: false,
  },
  {
    scope: 'erp:write',
    label: 'Write ERP',
    detail:
      'Create and update ERP records (including finance, sales, inventory, HR, CRM, tickets, and documents) visible to your company roles. No hard deletes.',
    category: 'ERP',
    isWrite: true,
    impliesRead: 'erp:read',
  },
  {
    scope: 'jobs:read',
    label: 'Read Jobs',
    detail:
      'Search jobs and read matches, applications, follow-ups, contacts, timelines, reminders, résumés, cover letters, preferences, credits, and unread mail summaries.',
    category: 'Jobs',
    isWrite: false,
  },
  {
    scope: 'jobs:write',
    label: 'Act in Jobs',
    detail:
      'Add external applications, update application stages/details/notes/follow-ups, log outside follow-up outreach, manage contacts and reminders, save jobs, approve or decline matches (starts AI Apply and spends one credit), and pause legacy matching.',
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
const LINEAR_MCP_BUNDLE_URL = `${LINEAR_MCP_REPO_URL}/releases/latest/download/linearbits.mcpb`;

function encodeBase64Utf8(value: string): string {
  if (typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  }
  return '';
}

function buildCursorDeeplink(mcpUrl: string): string {
  const config = encodeBase64Utf8(JSON.stringify({ url: mcpUrl }));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=linearbits&config=${encodeURIComponent(config)}`;
}

function buildVSCodeDeeplink(mcpUrl: string, insiders = false): string {
  const scheme = insiders ? 'vscode-insiders' : 'vscode';
  const payload = JSON.stringify({ name: 'linearbits', type: 'http', url: mcpUrl });
  return `${scheme}:mcp/install?${encodeURIComponent(payload)}`;
}

// Opens Claude's "Add custom connector" dialog with the name and URL filled in.
// The member still reviews and confirms it there.
function buildClaudeConnectorLink(mcpUrl: string): string {
  const params = new URLSearchParams({
    modal: 'add-custom-connector',
    connectorName: 'LinearBits',
    connectorUrl: mcpUrl,
  });
  return `https://claude.ai/customize/connectors?${params.toString()}`;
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
  supported: readonly string[] = [
    'profile:read',
    'learn:read',
    'learn:write',
    'workspace:read',
    'workspace:write',
    'erp:read',
    'erp:write',
    'jobs:read',
    'jobs:write',
  ],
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

interface ClientSetupAction {
  label: string;
  url: string;
  external: boolean;
}

/** Text to copy as it stands, so it never mixes alternatives or comments. */
interface ClientSetupBlock {
  label: string;
  code: string;
}

export interface ClientSetup {
  id: string;
  label: string;
  steps: readonly string[];
  note?: string;
  actions?: readonly ClientSetupAction[];
  blocks?: readonly ClientSetupBlock[];
}

const SIGN_IN_STEP = 'Sign in to LinearBits when your browser opens and choose what it can access.';

export function buildClientSetups(mcpUrl: string, token?: string): ClientSetup[] {
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  const headers = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const env = token ? { env: { LINEARBITS_MCP_TOKEN: token } } : {};
  const signIn = token ? 'Your new token is already filled in.' : SIGN_IN_STEP;
  return [
    {
      id: 'chatgpt',
      label: 'ChatGPT',
      steps: [
        'Open ChatGPT Plugins on the web, select +, then Add custom MCP server.',
        'Enter LinearBits as the name and paste the server URL above.',
        'Set authentication to OAuth, accept the risk warning and select Create as a plugin.',
        'Install the plugin, sign in to LinearBits and choose what it can access (select write scopes if you want ChatGPT to create or update records).',
        'In a chat, type @ and pick LinearBits.',
      ],
      note: 'In a managed workspace, an admin may need to allow custom MCP servers first.',
      actions: [
        { label: 'Open ChatGPT Plugins', url: 'https://chatgpt.com/plugins', external: true },
      ],
    },
    {
      id: 'claude',
      label: 'Claude',
      steps: [
        'Select Add to Claude. The name and server URL are already filled in.',
        'Confirm, then select Connect.',
        'Sign in to LinearBits and choose what it can access.',
      ],
      note: 'On Team and Enterprise plans, an Owner adds it for the organization first.',
      actions: [{ label: 'Add to Claude', url: buildClaudeConnectorLink(mcpUrl), external: true }],
    },
    {
      id: 'claude-code',
      label: 'Claude Code',
      steps: ['Run this in your terminal.', 'In Claude Code, run /mcp and sign in to LinearBits.'],
      blocks: [
        {
          label: 'Terminal',
          code: `claude mcp add --transport http linearbits ${mcpUrl}`,
        },
        {
          label: 'Or install the plugin, which adds the LinearBits skill',
          code: 'claude plugin marketplace add LinearBits/linear-mcp && claude plugin install linearbits@linearbits',
        },
      ],
    },
    {
      id: 'cursor',
      label: 'Cursor',
      steps: ['Select Install in Cursor, or paste the config below.', signIn],
      actions: [{ label: 'Install in Cursor', url: buildCursorDeeplink(mcpUrl), external: false }],
      blocks: [
        {
          label: '.cursor/mcp.json',
          code: json({ mcpServers: { linearbits: { url: mcpUrl, ...headers } } }),
        },
      ],
    },
    {
      id: 'vscode',
      label: 'VS Code',
      steps: ['Select Install in VS Code, or paste the config below.', signIn],
      actions: [
        { label: 'Install in VS Code', url: buildVSCodeDeeplink(mcpUrl), external: false },
        {
          label: 'Install in VS Code Insiders',
          url: buildVSCodeDeeplink(mcpUrl, true),
          external: false,
        },
      ],
      blocks: [
        {
          label: '.vscode/mcp.json',
          code: json({ servers: { linearbits: { type: 'http', url: mcpUrl, ...headers } } }),
        },
      ],
    },
    {
      id: 'codex',
      label: 'Codex CLI',
      steps: ['Run this in your terminal.', SIGN_IN_STEP],
      blocks: [
        { label: 'Terminal', code: `codex mcp add linearbits --url ${mcpUrl}` },
        {
          label: 'Or use a token from LINEARBITS_MCP_TOKEN in ~/.codex/config.toml',
          code: `[mcp_servers.linearbits]\nurl = "${mcpUrl}"\nbearer_token_env_var = "LINEARBITS_MCP_TOKEN"`,
        },
        ...(token
          ? [{ label: 'Set the token', code: `export LINEARBITS_MCP_TOKEN="${token}"` }]
          : []),
      ],
    },
    {
      id: 'gemini-cli',
      label: 'Gemini CLI',
      steps: ['Install the extension, or paste the config below.', signIn],
      blocks: [
        { label: 'Terminal', code: `gemini extensions install ${LINEAR_MCP_REPO_URL}` },
        {
          label: '~/.gemini/settings.json',
          code: json({ mcpServers: { linearbits: { httpUrl: mcpUrl, ...headers } } }),
        },
      ],
    },
    {
      id: 'antigravity',
      label: 'Antigravity',
      steps: ['Paste this into the config file.', signIn],
      blocks: [
        {
          label: '~/.gemini/antigravity/mcp_config.json',
          code: json({ mcpServers: { linearbits: { serverUrl: mcpUrl, ...headers } } }),
        },
      ],
    },
    {
      id: 'windsurf',
      label: 'Windsurf',
      steps: ['Paste this into the config file.', signIn],
      blocks: [
        {
          label: '~/.codeium/windsurf/mcp_config.json',
          code: json({ mcpServers: { linearbits: { serverUrl: mcpUrl, ...headers } } }),
        },
      ],
    },
    {
      id: 'zed',
      label: 'Zed',
      steps: ['Paste this into your settings. It needs Node.js 20 or later.', signIn],
      blocks: [
        {
          label: '~/.config/zed/settings.json',
          code: json({
            context_servers: {
              linearbits: { command: 'npx', args: ['-y', '@linearbits/mcp'], ...env },
            },
          }),
        },
      ],
    },
    {
      id: 'cline',
      label: 'Cline / Roo Code',
      steps: ['Paste this into the config file.', signIn],
      blocks: [
        {
          label: 'cline_mcp_settings.json',
          code: json({
            mcpServers: { linearbits: { type: 'streamableHttp', url: mcpUrl, ...headers } },
          }),
        },
      ],
    },
    {
      id: 'claude-desktop',
      label: 'Claude Desktop (local)',
      steps: [
        'Most people should use the Claude tab. Use this only for a local extension or config file.',
        'Download and open the extension, or paste the config below. The config needs Node.js 20 or later.',
      ],
      actions: [{ label: 'Download extension', url: LINEAR_MCP_BUNDLE_URL, external: true }],
      blocks: [
        {
          label: 'claude_desktop_config.json',
          code: json({
            mcpServers: { linearbits: { command: 'npx', args: ['-y', '@linearbits/mcp'], ...env } },
          }),
        },
      ],
    },
    {
      id: 'all',
      label: 'All local apps',
      steps: [
        'Run this in your terminal. It finds the AI apps on your computer and sets up each one. It needs Node.js 20 or later.',
        signIn,
      ],
      blocks: [
        {
          label: 'Terminal',
          code: `${token ? `LINEARBITS_MCP_TOKEN="${token}" ` : ''}npx -y @linearbits/mcp install`,
        },
      ],
    },
  ];
}

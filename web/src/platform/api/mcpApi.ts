import { platformFetchResult, type PlatformFetchInit } from './platformClient';

export interface McpScopeInfo {
  scope: string;
  label: string;
  detail: string;
  category: string;
  isWrite: boolean;
  impliesRead?: string;
}

interface McpConnectedApp {
  clientId: string;
  clientName: string;
  clientKind?: string;
  clientUri?: string;
  scopes: string[];
  connectedAt: string;
  lastUsedAt?: string;
}

export interface McpPersonalToken {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  expiresAt?: string;
  lastUsedAt?: string;
  createdAt: string;
}

interface McpToolSchema {
  type?: string;
  properties?: Record<
    string,
    {
      type?: string;
      description?: string;
      enum?: string[];
      minimum?: number;
      maximum?: number;
      minLength?: number;
      maxLength?: number;
      default?: unknown;
    }
  >;
  required?: string[];
}

interface McpRemoteTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: McpToolSchema;
  outputSchema?: McpToolSchema;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

interface McpResource {
  uri: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

interface McpResourceTemplate {
  uriTemplate: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

interface McpPrompt {
  name: string;
  title?: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

export interface McpExternalServer {
  id: string;
  name: string;
  endpointUrl: string;
  authType: 'none' | 'bearer' | 'headers';
  secretHint?: string;
  enabled: boolean;
  allowInCoach: boolean;
  tools: McpRemoteTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
  serverInfo?: Record<string, unknown>;
  lastStatus?: string;
  lastError?: string;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface McpOverviewResponse {
  mcpUrl: string;
  supportedScopes: string[];
  scopeCatalog: McpScopeInfo[];
  connectedApps: McpConnectedApp[];
  personalTokens: McpPersonalToken[];
  externalServers: McpExternalServer[];
  recentAuditCount: number;
}

export interface McpPlaygroundSource {
  source: string;
  name: string;
  kind: 'internal' | 'external';
  status?: string;
  tools: McpRemoteTool[];
  resources: McpResource[];
  resourceTemplates: McpResourceTemplate[];
  prompts: McpPrompt[];
}

interface McpContentBlock {
  type: string;
  text?: string;
  uri?: string;
  name?: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

export interface McpPlaygroundCallResult {
  isError: boolean;
  content: McpContentBlock[];
  structuredContent?: unknown;
  durationMs: number;
}

export interface McpPlaygroundResourceResult {
  contents: Array<{ uri: string; mimeType?: string; text?: string; blob?: string }>;
  durationMs: number;
}

export interface McpPlaygroundPromptResult {
  description?: string;
  text: string;
  durationMs: number;
}

export interface McpAuditEntry {
  id: string;
  direction: 'inbound' | 'outbound' | 'playground';
  actorName: string;
  method: string;
  target: string;
  scope?: string;
  ok: boolean;
  errorCode?: number;
  errorSummary?: string;
  durationMs: number;
  createdAt: string;
}

export interface McpOAuthClientInfo {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  client_kind?: string;
  token_endpoint_auth_method?: string;
  client_uri?: string;
  logo_uri?: string;
  scopes_supported?: string[];
}

interface McpServerCardTool {
  name: string;
  title?: string;
  description: string;
  scope?: string;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

export interface McpServerCardResponse {
  name: string;
  title: string;
  version: string;
  description: string;
  websiteUrl: string;
  documentationUrl?: string;
  protocolVersions?: string[];
  remotes: Array<{ type: string; url: string }>;
  scopes?: McpScopeInfo[];
  tools?: McpServerCardTool[];
  resources?: Array<{
    uri: string;
    name: string;
    title?: string;
    description?: string;
    scope?: string;
  }>;
  resourceTemplates?: Array<{
    uriTemplate: string;
    name: string;
    title?: string;
    description?: string;
    scope?: string;
  }>;
  prompts?: Array<{ name: string; title?: string; description?: string }>;
}

async function unwrap<T>(
  path: string,
  init?: PlatformFetchInit,
  fallbackError = 'Request failed',
): Promise<T> {
  const res = await platformFetchResult<T>(path, init);
  if (!res.ok) {
    throw new Error(res.error || fallbackError);
  }
  return res.data as T;
}

export function getMcpOverview(): Promise<McpOverviewResponse> {
  return unwrap<McpOverviewResponse>('/api/mcp/overview', undefined, 'Could not load MCP Hub.');
}

export function revokeMcpConnectedApp(clientId: string): Promise<void> {
  return unwrap<void>(`/api/mcp/connected-apps?client_id=${encodeURIComponent(clientId)}`, {
    method: 'DELETE',
  });
}

export function createMcpPersonalToken(input: {
  name: string;
  scopes: string[];
  expiresInDays: number;
}): Promise<{ token: McpPersonalToken; plaintext: string }> {
  return unwrap<{ token: McpPersonalToken; plaintext: string }>('/api/mcp/tokens', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function revokeMcpPersonalToken(id: string): Promise<void> {
  return unwrap<void>(`/api/mcp/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function createMcpExternalServer(input: {
  name: string;
  endpointUrl: string;
  authType: 'none' | 'bearer' | 'headers';
  secret?: string;
  allowInCoach: boolean;
}): Promise<{ server: McpExternalServer }> {
  return unwrap<{ server: McpExternalServer }>('/api/mcp/servers', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateMcpExternalServer(
  id: string,
  patch: Partial<{
    name: string;
    endpointUrl: string;
    authType: 'none' | 'bearer' | 'headers';
    secret: string;
    enabled: boolean;
    allowInCoach: boolean;
  }>,
): Promise<{ server: McpExternalServer }> {
  return unwrap<{ server: McpExternalServer }>(`/api/mcp/servers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function syncMcpExternalServer(id: string): Promise<{ server: McpExternalServer }> {
  return unwrap<{ server: McpExternalServer }>(`/api/mcp/servers/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
  });
}

export function deleteMcpExternalServer(id: string): Promise<void> {
  return unwrap<void>(`/api/mcp/servers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getMcpPlaygroundCatalog(): Promise<{ sources: McpPlaygroundSource[] }> {
  return unwrap<{ sources: McpPlaygroundSource[] }>('/api/mcp/playground/catalog');
}

export function callMcpPlaygroundTool(input: {
  source: string;
  tool: string;
  arguments: Record<string, unknown>;
}): Promise<McpPlaygroundCallResult> {
  return unwrap<McpPlaygroundCallResult>('/api/mcp/playground/call', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function readMcpPlaygroundResource(input: {
  source: string;
  uri: string;
}): Promise<McpPlaygroundResourceResult> {
  return unwrap<McpPlaygroundResourceResult>('/api/mcp/playground/resource', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getMcpPlaygroundPrompt(input: {
  source: string;
  prompt: string;
  arguments: Record<string, string>;
}): Promise<McpPlaygroundPromptResult> {
  return unwrap<McpPlaygroundPromptResult>('/api/mcp/playground/prompt', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMcpAuditLogs(limit = 50): Promise<{ entries: McpAuditEntry[] }> {
  return unwrap<{ entries: McpAuditEntry[] }>(`/api/mcp/audit?limit=${limit}`);
}

export function getMcpOAuthClient(clientId: string): Promise<{ client: McpOAuthClientInfo }> {
  return unwrap<{ client: McpOAuthClientInfo }>(
    `/api/mcp/oauth/client?client_id=${encodeURIComponent(clientId)}`,
  );
}

export function getMcpServerCard(): Promise<McpServerCardResponse> {
  return unwrap<McpServerCardResponse>(
    '/.well-known/mcp/server-card.json',
    { credentials: 'omit', auth: false },
    'Could not load MCP server card.',
  );
}

export function approveMcpOAuth(input: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  resource?: string;
  state: string;
}): Promise<{ redirect: string }> {
  return unwrap<{ redirect: string }>('/api/mcp/oauth/authorize', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

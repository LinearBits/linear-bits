/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type {
  McpAuditEntry,
  McpOverviewResponse,
  McpPlaygroundSource,
} from '@/platform/api/mcpApi';

const mcpApiMocks = vi.hoisted(() => ({
  getMcpOverview: vi.fn<() => Promise<McpOverviewResponse>>(),
  createMcpPersonalToken: vi.fn(),
  revokeMcpPersonalToken: vi.fn(async () => ({ ok: true })),
  revokeMcpConnectedApp: vi.fn(async () => ({ ok: true })),
  createMcpExternalServer: vi.fn(),
  syncMcpExternalServer: vi.fn(),
  updateMcpExternalServer: vi.fn(async () => ({ server: {} })),
  deleteMcpExternalServer: vi.fn(async () => ({ ok: true })),
  listMcpAuditLogs: vi.fn<() => Promise<{ entries: McpAuditEntry[] }>>(),
  getMcpPlaygroundCatalog: vi.fn<() => Promise<{ sources: McpPlaygroundSource[] }>>(),
  callMcpPlaygroundTool: vi.fn(),
  readMcpPlaygroundResource: vi.fn(),
  getMcpPlaygroundPrompt: vi.fn(),
}));

vi.mock('@/platform/api/mcpApi', () => mcpApiMocks);

import { McpHubSection } from './McpHubSection';

const baseOverview: McpOverviewResponse = {
  mcpUrl: 'https://linearbits.com/api/mcp',
  supportedScopes: [
    'learn:read',
    'learn:write',
    'workspace:read',
    'workspace:write',
    'jobs:read',
    'erp:read',
  ],
  scopeCatalog: [
    {
      scope: 'learn:read',
      label: 'Read learning progress',
      detail: 'Read courses & mastery',
      category: 'Learn',
      isWrite: false,
    },
    {
      scope: 'learn:write',
      label: 'Write study plans & bookmarks',
      detail: 'Save study notes',
      category: 'Learn',
      isWrite: true,
      impliesRead: 'learn:read',
    },
    {
      scope: 'workspace:read',
      label: 'Read canvases',
      detail: 'Read boards',
      category: 'Workspace',
      isWrite: false,
    },
  ],
  connectedApps: [
    {
      clientId: 'https://claude.ai/oauth/client.json',
      clientName: 'Claude Web',
      clientKind: 'cimd',
      scopes: ['learn:read', 'workspace:read'],
      connectedAt: '2026-12-16T00:00:00Z',
    },
  ],
  personalTokens: [],
  externalServers: [
    {
      id: 'srv-1',
      name: 'Docs MCP',
      endpointUrl: 'https://docs.example.com/mcp',
      authType: 'none',
      enabled: true,
      allowInCoach: true,
      lastStatus: 'connected',
      tools: [{ name: 'search_docs', description: 'Search docs' }],
      resources: [],
      prompts: [],
      createdAt: '2026-12-16T00:00:00Z',
      updatedAt: '2026-12-16T00:00:00Z',
    },
  ],
  recentAuditCount: 1,
};

describe('McpHubSection', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/profile#integrations');
    vi.clearAllMocks();
    mcpApiMocks.getMcpOverview.mockResolvedValue(baseOverview);
    mcpApiMocks.listMcpAuditLogs.mockResolvedValue({
      entries: [
        {
          id: 'aud-1',
          direction: 'inbound',
          actorName: 'Claude Web',
          method: 'tools/call',
          target: 'search_learning_catalog',
          scope: 'learn:read',
          ok: true,
          errorCode: 0,
          durationMs: 14,
          createdAt: '2026-12-16T01:00:00Z',
        },
      ],
    });
    mcpApiMocks.getMcpPlaygroundCatalog.mockResolvedValue({
      sources: [
        {
          source: 'linearbits',
          kind: 'internal',
          name: 'LinearBits Platform',
          tools: [
            {
              name: 'search_learning_catalog',
              description: 'Search curriculum',
              annotations: { readOnlyHint: true },
              inputSchema: {
                type: 'object',
                properties: { query: { type: 'string' } },
                required: ['query'],
              },
            },
          ],
          resources: [],
          resourceTemplates: [],
          prompts: [],
        },
      ],
    });
  });

  it('renders endpoint, setup snippets, CIMD connected app, and creates a one-time PAT', async () => {
    mcpApiMocks.createMcpPersonalToken.mockResolvedValueOnce({
      token: {
        id: 'pat-1',
        name: 'Cursor laptop',
        tokenPrefix: 'lb_pat_abc123',
        scopes: ['learn:read', 'workspace:read'],
        createdAt: '2026-12-16T02:00:00Z',
      },
      plaintext: 'lb_pat_secret_once_999',
    });

    render(<McpHubSection />);

    await screen.findByText('https://linearbits.com/api/mcp');
    expect(screen.getByText('Claude Web')).toBeTruthy();
    expect(screen.getByText('CIMD')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Cursor' }));
    expect(screen.getByText(/mcpServers/)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Token name/i), {
      target: { value: 'Cursor laptop' },
    });
    // Checking learn:write implies learn:read; unchecking learn:read clears learn:write.
    const learnRead = screen.getByRole('checkbox', { name: /learn:read/i }) as HTMLInputElement;
    const learnWrite = screen.getByRole('checkbox', { name: /learn:write/i }) as HTMLInputElement;
    fireEvent.click(learnRead);
    expect(learnRead.checked).toBe(false);
    fireEvent.click(learnWrite);
    expect(learnWrite.checked).toBe(true);
    expect(learnRead.checked).toBe(true);
    fireEvent.click(learnRead);
    expect(learnWrite.checked).toBe(false);
    fireEvent.click(learnRead);
    fireEvent.click(screen.getByRole('button', { name: /Create token/i }));

    await screen.findByText('lb_pat_secret_once_999');
    expect(screen.getByText(/Bearer lb_pat_secret_once_999/)).toBeTruthy();
    expect(mcpApiMocks.createMcpPersonalToken).toHaveBeenCalledWith({
      name: 'Cursor laptop',
      scopes: ['learn:read', 'workspace:read'],
      expiresInDays: 90,
    });
  });

  it('adds an external MCP server, runs playground tool, and loads audit log', async () => {
    mcpApiMocks.createMcpExternalServer.mockResolvedValueOnce({
      server: { id: 'srv-2', name: 'Linear Docs' },
      syncError: '',
    });
    mcpApiMocks.callMcpPlaygroundTool.mockResolvedValueOnce({
      isError: false,
      content: [],
      structuredContent: { items: ['two-sum'] },
      durationMs: 9,
    });

    render(<McpHubSection />);
    await screen.findByText('https://linearbits.com/api/mcp');

    fireEvent.click(screen.getByRole('tab', { name: /External Servers/i }));
    fireEvent.change(screen.getByPlaceholderText(/Server name/i), {
      target: { value: 'Linear Docs' },
    });
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/mcp\.example\.com\/mcp/i), {
      target: { value: 'https://mcp.linear.app/mcp' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Connect server/i }));

    await waitFor(() =>
      expect(mcpApiMocks.createMcpExternalServer).toHaveBeenCalledWith({
        name: 'Linear Docs',
        endpointUrl: 'https://mcp.linear.app/mcp',
        authType: 'none',
        secret: undefined,
        allowInCoach: true,
      }),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Playground' }));
    await waitFor(() => {
      expect(screen.getAllByText('search_learning_catalog').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Run tool/i }));
    await screen.findByText(/two-sum/);

    fireEvent.click(screen.getByRole('tab', { name: 'Audit Log' }));
    await screen.findByText(/tools\/call · search_learning_catalog/);
    expect(screen.getByText('14 ms')).toBeTruthy();
  });

  it('surfaces errors on failed disconnect, sync/delete, and audit log fetch instead of dropping them', async () => {
    mcpApiMocks.revokeMcpConnectedApp.mockRejectedValueOnce(new Error('Disconnect denied'));
    mcpApiMocks.syncMcpExternalServer.mockRejectedValueOnce(new Error('Upstream unreachable'));
    mcpApiMocks.deleteMcpExternalServer.mockRejectedValueOnce(new Error('Delete blocked'));
    mcpApiMocks.listMcpAuditLogs.mockRejectedValueOnce(new Error('Audit query failed'));

    render(<McpHubSection />);
    await screen.findByText('Claude Web');

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await screen.findByText('Disconnect denied');

    fireEvent.click(screen.getByRole('tab', { name: /External Servers/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync' }));
    await screen.findByText('Upstream unreachable');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Docs MCP' }));
    await screen.findByText('Delete blocked');

    fireEvent.click(screen.getByRole('tab', { name: 'Audit Log' }));
    await screen.findByText('Audit query failed');
  });

  it('keeps the open tab in the address and follows a link to it', async () => {
    window.history.replaceState(null, '', '/profile?mode=jobs&mcp=audit#integrations');
    render(<McpHubSection />);
    await screen.findByText(/tools\/call · search_learning_catalog/);
    expect(screen.getByRole('tab', { name: 'Audit Log' }).getAttribute('aria-selected')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: /External Servers/i }));
    expect(window.location.search).toBe('?mode=jobs&mcp=servers');
    expect(window.location.hash).toBe('#integrations');

    fireEvent.click(screen.getByRole('tab', { name: /Connect & Tokens/i }));
    expect(window.location.search).toBe('?mode=jobs');
  });
});

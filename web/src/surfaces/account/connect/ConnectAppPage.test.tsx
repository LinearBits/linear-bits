/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { McpOAuthClientInfo } from '@/platform/api/mcpApi';
import { queryClient } from '@/platform/api/query/queryClient';

const authMock = vi.hoisted(() => ({
  configured: true,
  isAnonymous: false,
  loading: false,
  impersonating: false,
  userId: 'user-1',
  profile: { id: 'user-1', email: 'u@example.com' },
}));

const mcpApiMocks = vi.hoisted(() => ({
  getMcpOAuthClient: vi.fn<(clientId: string) => Promise<{ client: McpOAuthClientInfo }>>(),
  approveMcpOAuth: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => authMock,
}));

vi.mock('@/shell/auth/ProductAuthGate', () => ({
  ProductAuthGate: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/platform/api/mcpApi', () => mcpApiMocks);

import { ConnectAppPage } from './ConnectAppPage';

describe('ConnectAppPage', () => {
  const assignSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    authMock.impersonating = false;
    window.history.replaceState(
      {},
      '',
      '/connect?client_id=https%3A%2F%2Fclaude.ai%2Fclient.json&redirect_uri=http%3A%2F%2F127.0.0.1%3A9123%2Fcb&code_challenge=abc123&code_challenge_method=S256&response_type=code&scope=learn%3Aread+learn%3Awrite+workspace%3Aread+erp%3Aread&state=st-1',
    );
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...window.location,
        search: window.location.search,
        href: window.location.href,
        assign: assignSpy,
      },
    });
    mcpApiMocks.getMcpOAuthClient.mockResolvedValue({
      client: {
        client_id: 'https://claude.ai/client.json',
        client_name: 'Claude Desktop',
        client_kind: 'cimd',
        redirect_uris: ['http://127.0.0.1:8080/cb'],
        scopes_supported: [
          'learn:read',
          'learn:write',
          'workspace:read',
          'workspace:write',
          'jobs:read',
          'jobs:write',
          'erp:read',
        ],
      },
    });
  });

  it('shows CIMD verified badge, implies read when write is selected, and approves PKCE flow', async () => {
    mcpApiMocks.approveMcpOAuth.mockResolvedValueOnce({
      redirect: 'http://127.0.0.1:9123/cb?code=code-1&state=st-1',
    });

    render(<ConnectAppPage />);

    await screen.findByText('Claude Desktop');
    expect(screen.getByText('Verified metadata')).toBeTruthy();

    // Toggling learn:write keeps/enables learn:read
    const learnReadCheckbox = screen.getByRole('checkbox', {
      name: /learn:read/i,
    }) as HTMLInputElement;
    const learnWriteCheckbox = screen.getByRole('checkbox', {
      name: /learn:write/i,
    }) as HTMLInputElement;
    fireEvent.click(learnReadCheckbox);
    expect(learnReadCheckbox.checked).toBe(false);
    fireEvent.click(learnWriteCheckbox);
    expect(learnWriteCheckbox.checked).toBe(true);
    expect(learnReadCheckbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Allow access' }));

    await waitFor(() =>
      expect(mcpApiMocks.approveMcpOAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          clientId: 'https://claude.ai/client.json',
          codeChallenge: 'abc123',
          codeChallengeMethod: 'S256',
          scope: expect.stringContaining('learn:write'),
          state: 'st-1',
        }),
      ),
    );
    expect(assignSpy).toHaveBeenCalledWith('http://127.0.0.1:9123/cb?code=code-1&state=st-1');
  });

  it('blocks approval during impersonation and handles denial redirect', async () => {
    authMock.impersonating = true;

    render(<ConnectAppPage />);
    await screen.findByText('Claude Desktop');

    expect(screen.getByRole('alert').textContent).toContain('Stop impersonating');
    expect(
      (screen.getByRole('button', { name: 'Allow access' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(assignSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:9123/cb?error=access_denied&state=st-1',
    );
  });

  it('handles passthrough OIDC scopes, custom schemes, opt-in write scopes, and confidential DCR clients', async () => {
    const search =
      '?client_id=lbc_cursor_1&redirect_uri=cursor%3A%2F%2Fanysphere.cursor-mcp%2Foauth%2Fcallback&response_type=code&scope=openid+offline_access&state=st-2';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...window.location,
        search,
        href: `https://linearbits.com/connect${search}`,
        assign: assignSpy,
      },
    });
    mcpApiMocks.getMcpOAuthClient.mockResolvedValueOnce({
      client: {
        client_id: 'lbc_cursor_1',
        client_name: 'Cursor IDE',
        client_kind: 'dcr',
        token_endpoint_auth_method: 'client_secret_basic',
        redirect_uris: ['cursor://anysphere.cursor-mcp/oauth/callback'],
        scopes_supported: ['learn:read', 'learn:write', 'workspace:read'],
      },
    });
    mcpApiMocks.approveMcpOAuth.mockResolvedValueOnce({
      redirect: 'cursor://anysphere.cursor-mcp/oauth/callback?code=code-2&state=st-2',
    });

    render(<ConnectAppPage />);
    await screen.findByText('Cursor IDE');

    // Empty / passthrough-only scope exposes write scopes as opt-in (unchecked initially)
    const learnWrite = screen.getByRole('checkbox', { name: /learn:write/i }) as HTMLInputElement;
    expect(learnWrite.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Select all (read & write)' }));
    expect(learnWrite.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Read-only only' }));
    expect(learnWrite.checked).toBe(false);
    fireEvent.click(learnWrite);
    expect(learnWrite.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Allow access' }));
    await waitFor(() =>
      expect(mcpApiMocks.approveMcpOAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          clientId: 'lbc_cursor_1',
          redirectUri: 'cursor://anysphere.cursor-mcp/oauth/callback',
          scope: expect.stringContaining('learn:write'),
        }),
      ),
    );
    await waitFor(() =>
      expect(assignSpy).toHaveBeenCalledWith(
        'cursor://anysphere.cursor-mcp/oauth/callback?code=code-2&state=st-2',
      ),
    );
  });
});

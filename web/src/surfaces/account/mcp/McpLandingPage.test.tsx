/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { McpServerCardResponse } from '@/platform/api/mcpApi';
import { queryClient } from '@/platform/api/query/queryClient';

const mcpApiMocks = vi.hoisted(() => ({
  getMcpServerCard: vi.fn<() => Promise<McpServerCardResponse>>(),
}));

vi.mock('@/platform/api/mcpApi', () => mcpApiMocks);
vi.mock('@/hooks/useSeoRoute', () => ({ useSeoRoute: vi.fn() }));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));

import { McpLandingPage } from './McpLandingPage';

describe('McpLandingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    mcpApiMocks.getMcpServerCard.mockResolvedValue({
      name: 'com.linearbits/linearbits',
      title: 'LinearBits',
      version: '2.2.0',
      description: 'LinearBits MCP server',
      websiteUrl: 'https://linearbits.com',
      remotes: [{ type: 'streamable-http', url: 'https://linearbits.com/api/mcp' }],
      resources: [
        {
          uri: 'linearbits://learn/progress',
          name: 'learning_progress',
          description: 'Progress',
          scope: 'learn:read',
        },
      ],
      resourceTemplates: [
        {
          uriTemplate: 'linearbits://learn/course/{id}',
          name: 'course_overview',
          scope: 'learn:read',
        },
      ],
      prompts: [
        {
          name: 'continue_learning',
          description: 'Next lesson',
        },
      ],
      tools: [
        {
          name: 'search',
          description: 'Search LinearBits documents',
          scope: 'learn:read',
          annotations: { readOnlyHint: true },
        },
        {
          name: 'fetch',
          description: 'Fetch a LinearBits document',
          scope: 'learn:read',
          annotations: { readOnlyHint: true },
        },
      ],
    });
  });

  it('includes the pause-only autopilot tool in the fallback catalog', () => {
    mcpApiMocks.getMcpServerCard.mockImplementation(() => new Promise(() => {}));

    render(<McpLandingPage />);

    expect(screen.getByText('set_autopilot')).toBeTruthy();
  });

  it('renders endpoint, one-click deeplinks, client tabs, and live server card tools', async () => {
    render(<McpLandingPage />);

    await screen.findByText('https://linearbits.com/api/mcp');
    expect(screen.getByText('com.linearbits/linearbits')).toBeTruthy();

    const cursorLink = screen.getByRole('link', { name: /Install in Cursor/i });
    expect(cursorLink.getAttribute('href')).toMatch(
      /^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?name=linearbits&config=/,
    );

    const vscodeLink = screen.getByRole('link', { name: /^Install in VS Code$/i });
    expect(vscodeLink.getAttribute('href')).toMatch(/^vscode:mcp\/install\?/);

    fireEvent.click(screen.getByRole('tab', { name: 'Gemini CLI' }));
    expect(screen.getAllByText(/httpUrl/).length).toBeGreaterThan(0);
    expect(screen.getByText(/gemini extensions install/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Antigravity' }));
    expect(screen.getAllByText(/serverUrl/).length).toBeGreaterThan(0);

    expect(screen.getByText('linearbits://learn/progress')).toBeTruthy();
    expect(screen.getByText('linearbits://learn/course/{id}')).toBeTruthy();
    expect(screen.getByText('continue_learning')).toBeTruthy();
    expect(screen.getByText(/get_problem_solutions/)).toBeTruthy();
    expect(screen.queryByText(/reference solutions are never returned/i)).toBeNull();
  });
});

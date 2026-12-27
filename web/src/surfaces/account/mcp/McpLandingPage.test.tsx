/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

  it('includes recent tools in the fallback catalog', () => {
    mcpApiMocks.getMcpServerCard.mockImplementation(() => new Promise(() => {}));

    render(<McpLandingPage />);

    expect(screen.getByText('create_application')).toBeTruthy();
    expect(screen.getByText('get_availability')).toBeTruthy();
  });

  it('opens on the ChatGPT steps and links to its plugin page', async () => {
    render(<McpLandingPage />);

    await screen.findByText('https://linearbits.com/api/mcp');
    expect(screen.getByRole('tab', { name: 'ChatGPT' }).getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Open ChatGPT Plugins' }).getAttribute('href')).toBe(
      'https://chatgpt.com/plugins',
    );
  });

  it('fills in the name and server URL in the Claude link', async () => {
    render(<McpLandingPage />);

    await screen.findByText('https://linearbits.com/api/mcp');
    fireEvent.click(screen.getByRole('tab', { name: 'Claude' }));
    expect(screen.getByRole('link', { name: 'Add to Claude' }).getAttribute('href')).toBe(
      'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=LinearBits&connectorUrl=https%3A%2F%2Flinearbits.com%2Fapi%2Fmcp',
    );
  });

  it('renders editor deeplinks, client configs, and live server card details', async () => {
    render(<McpLandingPage />);

    await screen.findByText('https://linearbits.com/api/mcp');
    expect(screen.getByText('com.linearbits/linearbits')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Cursor' }));
    expect(screen.getByRole('link', { name: 'Install in Cursor' }).getAttribute('href')).toMatch(
      /^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?name=linearbits&config=/,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'VS Code' }));
    expect(screen.getByRole('link', { name: 'Install in VS Code' }).getAttribute('href')).toMatch(
      /^vscode:mcp\/install\?/,
    );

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

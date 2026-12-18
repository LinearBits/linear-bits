import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'mcp',
  path: '/mcp',
  label: 'MCP Server',
  title: 'LinearBits MCP Server',
  load: () => import('./McpLandingPage').then((m) => ({ default: m.McpLandingPage })),
  analytics: 'mcp',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterMcp: '' } },
  seo: {
    index: {
      key: 'mcp',
      title: pageTitle('MCP server'),
      description:
        'Connect LinearBits to Claude, ChatGPT, Cursor, VS Code, Codex, Gemini CLI, Windsurf, Zed, and Cline via OAuth 2.1 Streamable HTTP MCP.',
      summary:
        'Install the official LinearBits MCP server (com.linearbits/linearbits) across AI assistants and IDEs over OAuth 2.1 or Personal Access Tokens.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});

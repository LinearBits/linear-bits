import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'sql-sandbox',
  path: '/sql-sandbox',
  label: 'SQL Sandbox',
  title: 'SQL Analytics Sandbox (DuckDB-Wasm)',
  load: () => import('./SqlSandboxToolPage').then((m) => ({ default: m.SqlSandboxToolPage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false },
  seo: {
    disallow: 'Interactive local SQL sandbox workbench',
  },
  commands: [
    {
      id: 'nav:sql-sandbox',
      title: 'SQL Analytics Sandbox',
      hint: 'DuckDB-Wasm',
      keywords: ['sql', 'duckdb', 'wasm', 'analytics', 'query', 'sandbox'],
    },
  ],
});

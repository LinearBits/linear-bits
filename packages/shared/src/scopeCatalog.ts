/**
 * Single source of truth for scoped MCP / Personal Access Token permission
 * metadata shared between the Integrations UI and generated/checked docs.
 * Mirrors Supabase's `packages/shared-data/scoped-access-token-permissions.ts`.
 */
export type TokenScopeRisk = 'low' | 'medium' | 'high';

export type TokenScopeCategoryKey = 'learn' | 'workspace' | 'erp' | 'jobs';

export interface TokenScopeDefinition {
  readonly id: string;
  readonly category: TokenScopeCategoryKey;
  readonly label: string;
  readonly description: string;
  readonly risk: TokenScopeRisk;
}

export const TOKEN_SCOPE_MODE_LABEL = {
  none: 'No access',
  read: 'Read only',
  write: 'Read and write',
} as const;

export const SCOPED_ACCESS_TOKEN_SCOPES: readonly TokenScopeDefinition[] = [
  {
    id: 'learn:read',
    category: 'learn',
    label: 'Learn (read)',
    description: 'Read learning progress, courses, lessons, problems, mastery, and study plans.',
    risk: 'low',
  },
  {
    id: 'learn:write',
    category: 'learn',
    label: 'Learn (write)',
    description: 'Save problem bookmarks and create study plans.',
    risk: 'medium',
  },
  {
    id: 'workspace:read',
    category: 'workspace',
    label: 'Workspace (read)',
    description: 'Search workspace items and read canvases, bookings, and tickets.',
    risk: 'low',
  },
  {
    id: 'workspace:write',
    category: 'workspace',
    label: 'Workspace (write)',
    description: 'Create canvases and append canvas notes.',
    risk: 'medium',
  },
  {
    id: 'erp:read',
    category: 'erp',
    label: 'ERP (read)',
    description: 'List ERP workspaces and run read-only ERP searches (requires verified email).',
    risk: 'medium',
  },
  {
    id: 'jobs:read',
    category: 'jobs',
    label: 'Jobs (read)',
    description: 'Read jobs, matches, applications, preferences, credits, and résumés.',
    risk: 'low',
  },
  {
    id: 'jobs:write',
    category: 'jobs',
    label: 'Jobs (write)',
    description: 'Save jobs, approve matches (spends credits), toggle autopilot, and update notes.',
    risk: 'high',
  },
];

export type ScopedTokenId = (typeof SCOPED_ACCESS_TOKEN_SCOPES)[number]['id'];

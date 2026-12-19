/**
 * Standardized account-scoped query keys for a resource domain.
 * `useAccountQuery` prepends `currentAccountSession().identity` automatically.
 */
export const resourceKeys = {
  all: () => ['domain', 'resources'] as const,
  list: (filter?: string) =>
    filter
      ? (['domain', 'resources', 'list', filter] as const)
      : (['domain', 'resources', 'list'] as const),
  detail: (id: string) => ['domain', 'resources', 'detail', id] as const,
};

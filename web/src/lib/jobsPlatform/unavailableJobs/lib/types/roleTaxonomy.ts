export const ROLE_CATEGORIES = [] as const;
export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

export function isRoleCategory(_value: unknown): _value is RoleCategory {
  return false;
}

export function roleLabel(_category: string): string {
  return 'Not a tech role';
}

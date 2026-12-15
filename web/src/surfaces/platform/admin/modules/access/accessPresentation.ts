import type { AdminAccessRow } from './accessApi';

export const ACCESS_ROLES: { id: string; label: string; hint: string }[] = [
  { id: 'admin', label: 'Admin', hint: 'Exactly the modules ticked below — nothing else.' },
  { id: '', label: 'No access', hint: 'Removes this account from the console entirely.' },
];

export function accessRoleLabel(role: string): string {
  if (role === 'owner') return 'Platform admin';
  if (role === 'support') return 'Support (legacy)';
  if (role === 'editor') return 'Editor (legacy)';
  return ACCESS_ROLES.find((entry) => entry.id === role)?.label ?? (role || 'No access');
}

export function accessIdentity(row: AdminAccessRow): string {
  return row.email || row.display_name || row.id;
}

import { describe, expect, it } from 'vitest';
import { type Profile } from '@linearbits/shared/api/types';
import { isPlatformOwner, profileCanAccessModule } from '@linearbits/shared/permissions';
import { adminModules, canOpenAdminModule } from '@admin/shell/adminRegistry';
import { COMP_DURATIONS } from './compsApi';

function profile(overrides: Partial<Profile>): Profile {
  return {
    id: '1',
    email: 'admin@linearbits.com',
    display_name: 'Operator',
    avatar_seed: 'operator',
    is_admin: false,
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('Free Access module', () => {
  const module = adminModules.find((m) => m.id === 'comps')!;

  it('is owner-only and not reachable through any grant', () => {
    expect(module.ownerOnly).toBe(true);
    const billingAdmin = profile({
      admin_role: 'admin',
      admin_modules: { billing: 'manage', 'billing-catalog': 'manage' },
    });
    expect(profileCanAccessModule(billingAdmin, 'billing', 'manage')).toBe(false);
    expect(canOpenAdminModule(billingAdmin, module)).toBe(false);

    const owner = profile({ admin_role: 'owner' });
    expect(isPlatformOwner(owner)).toBe(true);
    expect(canOpenAdminModule(owner, module)).toBe(true);
  });

  it('is not a grantable row in the access grid', () => {
    // A grid row for it would imply it can be handed out, which is exactly what
    // ownerOnly exists to prevent.
    const staff = profile({ admin_role: 'admin', admin_modules: { comps: 'manage' } });
    expect(canOpenAdminModule(staff, module)).toBe(false);
  });

  it('offers exactly the four durations the server accepts', () => {
    expect(COMP_DURATIONS.map((d) => d.id)).toEqual(['week', 'two_week', 'month', 'year']);
    for (const option of COMP_DURATIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(option.hint.length).toBeGreaterThan(0);
    }
  });
});

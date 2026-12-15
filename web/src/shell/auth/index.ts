export { AuthButton } from './AuthButton';
export { AuthProvider } from './AuthProvider';
export { useAuth, useAuthOptional } from '@/platform/session/authContext';
export { invalidateBillingPlansCache, useEntitlements } from '@/hooks/useEntitlements';

// ResetPasswordPage: route-only deep import (lazy in App) — keep out of this barrel.
//
// authEvents and authBroadcast are also deliberately absent. Both are
// dependency-free event buses, and their callers (billing, learn) are reached
// by this barrel's own AuthUserMenu — importing them from here would close a
// cycle. Use '@/shell/auth/authEvents' / '@/shell/auth/authBroadcast'.

import { lazy, Suspense } from 'react';
import { useAuth } from '@/platform/session/authContext';

const ActivationBanner = lazy(() =>
  import('@/shell/auth/ActivationBanner').then((m) => ({ default: m.ActivationBanner })),
);
const ImpersonationBanner = lazy(() =>
  import('@/shell/auth/ImpersonationBanner').then((m) => ({ default: m.ImpersonationBanner })),
);
const TermsUpdateBanner = lazy(() =>
  import('@/shell/auth/TermsUpdateBanner').then((m) => ({ default: m.TermsUpdateBanner })),
);

export function AccountStateBanners() {
  const { impersonating, profile, isAnonymous } = useAuth();
  const needsActivation = Boolean(
    profile?.email?.trim() && !profile.email_verified_at && !isAnonymous,
  );
  return (
    <Suspense fallback={null}>
      {impersonating ? <ImpersonationBanner /> : null}
      {needsActivation ? <ActivationBanner /> : null}
      {profile && !isAnonymous && !impersonating ? <TermsUpdateBanner /> : null}
    </Suspense>
  );
}

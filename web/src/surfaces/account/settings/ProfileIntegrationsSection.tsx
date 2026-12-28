import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyRoundIcon } from 'lucide-react';
import { IconChip } from '@/components/shared/profileUi';
import { Button } from '@linearbits/shared/ui/formControls';
import { Notice, Skeleton } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  getIntegrationCatalog,
  getProfileIntegrations,
  type IntegrationCatalog,
  type ProfileIntegrations,
} from '@/platform/api/profileIntegrationsApi';
import { AiProvidersPanel } from './AiProvidersPanel';
import { StorageProvidersPanel } from './StorageProvidersPanel';
import type { StorageOAuthReturn } from './storageOAuthReturn';
import { useIntegrationsAvailable } from './useIntegrationsAvailable';

/**
 * AI providers and export storage on one account record.
 *
 * Pro gate: one rule for both, matching the server. Connecting, replacing and
 * activating are Pro (the API refuses those writes on Free), while reading and
 * removing stay open so an account that drops to Free can still see and revoke
 * what it connected. The old Learn panel hid everything behind an upsell and
 * the Jobs panel showed no gate at all; neither matched what the API does.
 */
export function ProfileIntegrationsSection({
  storageReturn = null,
  unavailableMessage,
}: {
  storageReturn?: StorageOAuthReturn | null;
  unavailableMessage?: string;
}) {
  const available = useIntegrationsAvailable();
  const access = usePersonalizationAccess({
    source: 'integrations',
    title: 'Connect your tools with Pro',
    lede: 'Your own AI keys and export storage are part of Pro. Anything already connected stays visible and removable.',
  });
  const { isAnonymous, loading, userId } = useAuth();
  if (!available.ai && !available.storage) {
    return unavailableMessage ? (
      <p className={cn(chromeText.sm, 'rounded-md border border-edge bg-panel2 p-3 text-ink2')}>
        {unavailableMessage}
      </p>
    ) : null;
  }
  if (loading || access.pending) {
    return <Skeleton ariaLabel="Loading your integrations" className="h-40 rounded-[1rem]" />;
  }
  if (isAnonymous || !userId) return <SignedOutIntegrations />;
  const locked = !access.planUnresolved && !access.canMark;
  return (
    <IntegrationsBody
      key={userId}
      accountId={userId}
      showAi={available.ai}
      showStorage={available.storage}
      locked={locked}
      requirePro={access.requireAccount}
      storageReturn={storageReturn}
    />
  );
}

function SignedOutIntegrations() {
  return (
    <div className="profile-app" data-hue="emerald">
      <div className="pf-card">
        <div className="flex items-start gap-3">
          <IconChip icon={KeyRoundIcon} />
          <div className="min-w-0 flex-1">
            <p className={cn('text-ink2', chromeText.sm)}>
              Sign in to connect your own AI provider keys and an export destination.
            </p>
            <Button
              className="mt-2.5"
              variant="primary"
              onClick={() => openAuthDialog({ tab: 'signup', source: 'integrations' })}
            >
              Sign in
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function IntegrationsBody({
  accountId,
  showAi,
  showStorage,
  locked,
  requirePro,
  storageReturn,
}: {
  accountId: string;
  showAi: boolean;
  showStorage: boolean;
  locked: boolean;
  requirePro: () => boolean;
  storageReturn: StorageOAuthReturn | null;
}) {
  const [status, setStatus] = useState<ProfileIntegrations | null>(null);
  const [catalog, setCatalog] = useState<IntegrationCatalog | null>(null);
  const [loadError, setLoadError] = useState('');
  const [fetching, setFetching] = useState(true);
  // A reply for another account (a tab switched it) must not land on this one.
  const accountRef = useRef(accountId);
  accountRef.current = accountId;

  const refresh = useCallback(async () => {
    const account = accountRef.current;
    setFetching(true);
    setLoadError('');
    const [result, nextCatalog] = await Promise.all([
      getProfileIntegrations(),
      getIntegrationCatalog(),
    ]);
    if (accountRef.current !== account) return;
    setCatalog(nextCatalog);
    // A failed read keeps the previous status and says so: rendering it as
    // "nothing connected" invites someone to paste a key they already saved.
    if (result.ok) setStatus(result.data);
    else setLoadError('Could not load your integrations. Saved connections are still in place.');
    setFetching(false);
  }, []);

  useEffect(() => {
    setStatus(null);
    void refresh();
  }, [accountId, refresh]);

  if (fetching && !status) {
    return <Skeleton ariaLabel="Loading your integrations" className="h-40 rounded-theme" />;
  }

  return (
    <div className="profile-app pf-cq" data-hue="emerald">
      <div className="pf-cq-grid grid items-start gap-4">
        {loadError ? (
          <div className="pf-cq-span">
            <Notice
              badge="Unavailable"
              badgeTone="warning"
              title="Connection status is unavailable"
              description={loadError}
              actions={
                <Button onClick={() => void refresh()} loading={fetching}>
                  Retry
                </Button>
              }
            />
          </div>
        ) : null}
        {locked && showStorage ? (
          <p
            className={cn(
              'pf-cq-span rounded-[var(--pf-radius-ctl)] border border-[var(--ph-line)] bg-[var(--ph-soft)] px-3.5 py-2.5 text-ink2',
              chromeText.sm,
            )}
          >
            Connecting a cloud storage provider is part of Pro. Your own AI keys work on every
            signed-in account.
          </p>
        ) : null}
        {showAi ? (
          <AiProvidersPanel
            status={status}
            catalog={catalog?.aiProviders ?? null}
            customPresets={catalog?.customPresets ?? null}
            localEndpointsAllowed={catalog?.localEndpointsAllowed ?? false}
            locked={false}
            requirePro={requirePro}
            onChange={setStatus}
          />
        ) : null}
        {showStorage ? (
          <StorageProvidersPanel
            status={status}
            catalog={catalog?.storageProviders ?? null}
            locked={locked}
            requirePro={requirePro}
            onChange={setStatus}
            oauthReturn={storageReturn}
          />
        ) : null}
      </div>
    </div>
  );
}

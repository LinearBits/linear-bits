import { useEffect, useId, useRef, useState } from 'react';
import { CloudIcon, ExternalLinkIcon, LockKeyholeIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { Notice } from '@linearbits/design/components';
import { currentAccountSession } from '@/lib/session/accountSession';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  activateStorageProvider,
  connectS3Storage,
  disconnectStorageProvider,
  startStorageOAuth,
  STORAGE_PROVIDER_CATALOG,
  testStorageProvider,
  type ProfileIntegrations,
  type ProfileIntegrationsResult,
  type StorageIntegrationStatus,
  type StorageProviderDefinition,
  type StorageProviderId,
} from '@/platform/api/profileIntegrationsApi';
import {
  IntegrationMessage,
  IntegrationPanel,
  ProActionButton,
  ProviderTile,
  integrationInputClass,
} from './integrationsUi';
import { storageOAuthReturnMessage, type StorageOAuthReturn } from './storageOAuthReturn';

const SAVE_FAILED = 'Could not save that change. Try again.';
const S3_ACCESS_KEY_URL = 'https://console.aws.amazon.com/iam/home#/security_credentials';
const STORAGE_OAUTH_HOSTS: Readonly<Record<Exclude<StorageProviderId, 's3'>, string>> = {
  google_drive: 'accounts.google.com',
  onedrive: 'login.microsoftonline.com',
  dropbox: 'www.dropbox.com',
};

function safeStorageOAuthUrl(
  provider: Exclude<StorageProviderId, 's3'>,
  raw: string | undefined,
): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== STORAGE_OAUTH_HOSTS[provider] ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

type S3Draft = {
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
};

const EMPTY_S3: S3Draft = {
  endpoint: '',
  region: 'us-east-1',
  bucket: '',
  prefix: 'linearbits',
  accessKeyId: '',
  secretAccessKey: '',
  sessionToken: '',
};

const S3_FIELDS: ReadonlyArray<{
  field: keyof S3Draft;
  label: string;
  placeholder: string;
  secret?: boolean;
  wide?: boolean;
}> = [
  { field: 'endpoint', label: 'HTTPS endpoint', placeholder: 'https://s3.us-east-1.amazonaws.com' },
  { field: 'region', label: 'Region', placeholder: 'us-east-1' },
  { field: 'bucket', label: 'Bucket', placeholder: 'my-private-bucket' },
  { field: 'prefix', label: 'Folder prefix (optional)', placeholder: 'linearbits' },
  { field: 'accessKeyId', label: 'Access key ID', placeholder: 'AKIA…' },
  { field: 'secretAccessKey', label: 'Secret access key', placeholder: 'Secret key', secret: true },
  {
    field: 'sessionToken',
    label: 'Session token (optional)',
    placeholder: 'Temporary session token',
    secret: true,
    wide: true,
  },
];

function statusFor(
  status: ProfileIntegrations | null,
  definition: StorageProviderDefinition,
): StorageIntegrationStatus {
  return (
    status?.storage?.providers.find(({ provider }) => provider === definition.id) ?? {
      provider: definition.id,
      configured: false,
      authKind: definition.authKind,
      active: false,
    }
  );
}

function formatTimestamp(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Where résumé and document exports from Jobs are written. */
export function StorageProvidersPanel({
  status,
  catalog,
  locked,
  requirePro,
  onChange,
  oauthReturn,
}: {
  status: ProfileIntegrations | null;
  catalog: StorageProviderDefinition[] | null;
  locked: boolean;
  requirePro: () => boolean;
  onChange: (next: ProfileIntegrations) => void;
  oauthReturn: StorageOAuthReturn | null;
}) {
  const ids = useId().replace(/:/g, '');
  const providers = catalog?.length ? catalog : STORAGE_PROVIDER_CATALOG;
  const [selectedId, setSelectedId] = useState<StorageProviderId>(
    () => oauthReturn?.provider ?? status?.storage?.activeProvider ?? 'google_drive',
  );
  const selected = providers.find(({ id }) => id === selectedId) ?? providers[0]!;
  const current = statusFor(status, selected);
  const [s3, setS3] = useState<S3Draft>(EMPTY_S3);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [returnNotice, setReturnNotice] = useState(oauthReturn);
  const mountedRef = useRef(true);
  const inFlightEpochRef = useRef<number | null>(null);
  const identityEpochRef = useRef(currentAccountSession().identityEpoch);
  identityEpochRef.current = currentAccountSession().identityEpoch;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stillActive = (startedEpoch: number) =>
    mountedRef.current && currentAccountSession().identityEpoch === startedEpoch;

  const savedS3 = status?.storage?.providers.find(({ provider }) => provider === 's3')?.config;
  // Keyed on the saved values, not the config object: every integrations write
  // (an AI key change above, another provider activated) returns a fresh status,
  // and following its identity reverted an endpoint or bucket being typed here.
  const hasSavedS3 = Boolean(savedS3);
  const savedEndpoint = savedS3?.endpoint;
  const savedRegion = savedS3?.region;
  const savedBucket = savedS3?.bucket;
  const savedPrefix = savedS3?.prefix;
  useEffect(() => {
    if (!hasSavedS3) return;
    setS3((draft) => ({
      ...draft,
      endpoint: savedEndpoint ?? draft.endpoint,
      region: savedRegion ?? draft.region,
      bucket: savedBucket ?? draft.bucket,
      prefix: savedPrefix ?? draft.prefix,
    }));
  }, [hasSavedS3, savedEndpoint, savedRegion, savedBucket, savedPrefix]);

  const activeId = status?.storage?.activeProvider;
  const active = activeId ? providers.find(({ id }) => id === activeId) : undefined;
  const activeStatus = active ? statusFor(status, active) : null;
  const endpointInvalid = Boolean(s3.endpoint.trim()) && !/^https:\/\//i.test(s3.endpoint.trim());
  const s3Ready =
    Boolean(s3.endpoint.trim() && s3.bucket.trim()) &&
    Boolean(s3.accessKeyId.trim() && s3.secretAccessKey.trim()) &&
    !endpointInvalid;

  const begin = () => {
    setBusy(true);
    setError('');
    setSuccess('');
    setReturnNotice(null);
  };

  const run = async (action: () => Promise<ProfileIntegrationsResult>, message: string) => {
    const startedEpoch = identityEpochRef.current;
    if (inFlightEpochRef.current === startedEpoch) return;
    inFlightEpochRef.current = startedEpoch;
    begin();
    const result = await action();
    if (inFlightEpochRef.current === startedEpoch) inFlightEpochRef.current = null;
    if (!stillActive(startedEpoch)) return;
    setBusy(false);
    if (!result.ok) {
      setError(humanizeRequestError(result, SAVE_FAILED));
      return;
    }
    onChange(result.data);
    setSuccess(message);
  };

  const connectOAuth = async (id: StorageProviderId = selected.id) => {
    if (id === 's3') return;
    const startedEpoch = identityEpochRef.current;
    if (inFlightEpochRef.current === startedEpoch) return;
    inFlightEpochRef.current = startedEpoch;
    begin();
    const result = await startStorageOAuth(id, !activeId);
    if (!stillActive(startedEpoch)) {
      if (inFlightEpochRef.current === startedEpoch) inFlightEpochRef.current = null;
      return;
    }
    if (!result.ok) {
      if (inFlightEpochRef.current === startedEpoch) inFlightEpochRef.current = null;
      setBusy(false);
      setError(humanizeRequestError(result, SAVE_FAILED));
      return;
    }
    const safeUrl = safeStorageOAuthUrl(id, result.authorizationUrl);
    if (!safeUrl) {
      if (inFlightEpochRef.current === startedEpoch) inFlightEpochRef.current = null;
      setBusy(false);
      setError(SAVE_FAILED);
      return;
    }
    window.location.assign(safeUrl);
  };

  const test = async () => {
    const startedEpoch = identityEpochRef.current;
    if (inFlightEpochRef.current === startedEpoch) return;
    inFlightEpochRef.current = startedEpoch;
    begin();
    const result = await testStorageProvider(selected.id);
    if (inFlightEpochRef.current === startedEpoch) inFlightEpochRef.current = null;
    if (!stillActive(startedEpoch)) return;
    setBusy(false);
    if (!result.ok) {
      setError(humanizeRequestError(result, 'The connection test failed. Try again.'));
      return;
    }
    const when = formatTimestamp(result.testedAt);
    setSuccess(when ? `Connection verified ${when}.` : 'Connection verified.');
  };

  const remove = () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    setConfirmRemove(false);
    const startedEpoch = identityEpochRef.current;
    void run(async () => {
      const result = await disconnectStorageProvider(selected.id);
      if (result.ok && stillActive(startedEpoch) && selected.id === 's3') setS3(EMPTY_S3);
      return result;
    }, `${selected.label} disconnected.`);
  };

  const unavailableCopy =
    selected.id === 's3'
      ? 'S3 storage is not switched on for this server yet.'
      : `${selected.label} is not switched on for this server yet.`;
  const returned = returnNotice
    ? storageOAuthReturnMessage(
        returnNotice,
        providers.find(({ id }) => id === returnNotice.provider)?.label ?? 'Storage',
      )
    : null;

  return (
    <IntegrationPanel
      titleId={`${ids}-title`}
      icon={CloudIcon}
      title="Export storage"
      description="Where résumés and documents you export from Jobs are saved."
    >
      {returned ? (
        <Notice
          badge={returned.tone === 'good' ? 'Connected' : 'Not connected'}
          badgeTone={returned.tone === 'good' ? 'success' : 'warning'}
          title={returned.text}
          onDismiss={() => setReturnNotice(null)}
          compact
        />
      ) : null}
      {active && activeStatus?.configured ? (
        <p
          className={cn(
            'rounded-[var(--pf-radius-ctl)] border border-[var(--ph-line)] bg-[var(--ph-soft)] px-3 py-2 text-ink2',
            chromeText.sm,
          )}
        >
          Exports save to <strong className="text-ink">{active.label}</strong>
          {activeStatus.accountLabel ? ` · ${activeStatus.accountLabel}` : ''}
        </p>
      ) : (
        <p className={cn('text-ink3', chromeText.sm)}>
          No destination yet: exports download to this device.
        </p>
      )}

      <div
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2"
        role="group"
        aria-label="Storage providers"
      >
        {providers.map((definition) => {
          const providerStatus = statusFor(status, definition);
          const opensConsent =
            definition.id !== 's3' &&
            definition.available &&
            !providerStatus.configured &&
            !locked &&
            !busy;
          return (
            <ProviderTile
              key={definition.id}
              controls={`${ids}-form`}
              label={definition.label}
              description={definition.description}
              selected={definition.id === selected.id}
              configured={providerStatus.configured}
              active={providerStatus.active && providerStatus.configured}
              notice={
                opensConsent
                  ? 'Opens provider sign-in'
                  : !definition.available && !providerStatus.configured
                    ? 'Unavailable'
                    : undefined
              }
              onSelect={() => {
                setSelectedId(definition.id);
                setConfirmRemove(false);
                setError('');
                setSuccess('');
                // One click: an unconnected OAuth provider goes straight to its consent screen.
                if (opensConsent) {
                  void connectOAuth(definition.id);
                }
              }}
            />
          );
        })}
      </div>

      <form
        id={`${ids}-form`}
        className="pf-inset min-w-0 space-y-3.5"
        aria-labelledby={`${ids}-provider`}
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || inFlightEpochRef.current === identityEpochRef.current) return;
          if (locked) {
            requirePro();
            return;
          }
          if (!selected.available) return;
          if (selected.id === 's3') {
            if (!s3Ready) return;
            void run(async () => {
              const result = await connectS3Storage({
                ...s3,
                activate: !activeId || current.active,
              });
              if (result.ok && stillActive(identityEpochRef.current)) {
                setS3((draft) => ({
                  ...draft,
                  accessKeyId: '',
                  secretAccessKey: '',
                  sessionToken: '',
                }));
              }
              return result;
            }, 'S3 connection verified and saved.');
          } else {
            void connectOAuth();
          }
        }}
      >
        <div>
          <h4 id={`${ids}-provider`} className="pf-card__title">
            {selected.label}
          </h4>
          <p className={cn('text-ink3', chromeText.xs)}>
            {current.configured
              ? `${current.accountLabel || 'Connected'}${
                  formatTimestamp(current.updatedAt)
                    ? ` · verified ${formatTimestamp(current.updatedAt)}`
                    : ''
                }`
              : selected.available
                ? 'Not connected.'
                : unavailableCopy}
          </p>
        </div>

        {selected.id === 's3' ? (
          <a
            href={S3_ACCESS_KEY_URL}
            target="linearbits_storage_key_s3"
            rel="noopener"
            className={cn(
              'inline-flex items-center gap-1 font-semibold text-[var(--ph)] hover:underline',
              chromeText.xs,
            )}
          >
            Create an access key · AWS IAM
            <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        ) : null}
        {selected.id === 's3' ? (
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
            {S3_FIELDS.map(({ field, label, placeholder, secret, wide }) => (
              <label
                key={field}
                className={cn(
                  'grid min-w-0 gap-1.5 text-xs font-semibold text-ink2',
                  wide && 'col-span-full',
                )}
              >
                {label}
                <input
                  className={integrationInputClass}
                  type={secret ? 'password' : 'text'}
                  value={s3[field]}
                  placeholder={placeholder}
                  autoComplete={secret ? 'new-password' : 'off'}
                  spellCheck={false}
                  disabled={busy}
                  aria-invalid={field === 'endpoint' && endpointInvalid}
                  aria-describedby={
                    field === 'endpoint' && endpointInvalid ? `${ids}-endpoint-error` : undefined
                  }
                  onChange={(event) => {
                    const { value } = event.target;
                    setS3((draft) => ({ ...draft, [field]: value }));
                  }}
                />
                {field === 'endpoint' && endpointInvalid ? (
                  <span id={`${ids}-endpoint-error`} className="font-normal text-bad">
                    The endpoint must start with https://
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        ) : null}

        <p className={cn('flex items-start gap-1.5 text-ink3', chromeText.xs)}>
          <LockKeyholeIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
          OAuth tokens and S3 credentials are encrypted on the server and never sent back to this
          browser.
        </p>
        <IntegrationMessage error={error} success={success} />
        <div className="-mx-3.5 -mb-3.5 flex flex-wrap gap-2 border-t border-border-default bg-surface-75 px-3.5 py-2.5 rounded-b-[var(--pf-radius)]">
          <ProActionButton
            type="submit"
            variant="primary"
            locked={locked}
            requirePro={requirePro}
            loading={busy}
            disabled={!locked && (!selected.available || (selected.id === 's3' && !s3Ready))}
          >
            {selected.id === 's3' ? null : <ExternalLinkIcon className="size-3.5" aria-hidden />}
            {current.configured
              ? selected.id === 's3'
                ? 'Replace credentials'
                : `Reconnect ${selected.label}`
              : `Connect ${selected.label}`}
          </ProActionButton>
          {current.configured ? (
            <Button disabled={busy} onClick={() => void test()}>
              Test connection
            </Button>
          ) : null}
          {current.configured && !current.active ? (
            <ProActionButton
              locked={locked}
              requirePro={requirePro}
              disabled={busy}
              onClick={() =>
                void run(
                  () => activateStorageProvider(selected.id),
                  `Exports now save to ${selected.label}.`,
                )
              }
            >
              Use for exports
            </ProActionButton>
          ) : null}
          {current.configured ? (
            <Button variant="danger" disabled={busy} onClick={remove}>
              <Trash2Icon className="size-3.5" aria-hidden />
              {confirmRemove ? 'Confirm disconnect' : 'Disconnect'}
            </Button>
          ) : null}
        </div>
      </form>
    </IntegrationPanel>
  );
}

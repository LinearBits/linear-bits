import { AlertTriangleIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/shared/formControls';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type {
  AIProviderDefinition,
  ProfileIntegrations,
} from '@/platform/api/profileIntegrationsApi';
import { IntegrationMessage, ProActionButton, integrationInputClass } from './integrationsUi';

const FEATURE_OPTIONS = [
  {
    id: 'resume',
    label: 'Résumé Studio',
    description: 'Powers Polish with AI, Edit with AI, and Tailoring.',
  },
  {
    id: 'apply',
    label: 'AI Apply',
    description: 'Powers autonomous and guided application submissions.',
  },
  {
    id: 'writing',
    label: 'Writing & Letters',
    description: 'Powers cover letter drafting and bullet rewriting.',
  },
] as const;

export function AiProvidersFeatureRouting({
  ids,
  status,
  providers,
  connectedProviders,
  routes,
  locked,
  routeDirty,
  routeSaving,
  routeError,
  routeSuccess,
  onSaveRoutes,
  onChangeRoutes,
}: {
  ids: string;
  status: ProfileIntegrations | null;
  providers: readonly AIProviderDefinition[];
  connectedProviders: readonly AIProviderDefinition[];
  routes: Record<string, { provider: string; model: string }>;
  locked: boolean;
  routeDirty: boolean;
  routeSaving: boolean;
  routeError: string;
  routeSuccess: string;
  onSaveRoutes: () => void;
  onChangeRoutes: (
    updater: (
      prev: Record<string, { provider: string; model: string }>,
    ) => Record<string, { provider: string; model: string }>,
  ) => void;
}) {
  return (
    <div className="pf-inset space-y-3.5 border-t border-edge pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge pb-2">
        <div>
          <h4 className="pf-card__title flex items-center gap-1.5">
            <SparklesIcon className="size-3.5 text-brand" />
            Per-feature AI routing
          </h4>
          <p className={cn('text-ink3', chromeText.xs)}>
            Optionally route specific features to different providers or models. Unset features
            follow your default provider.
          </p>
        </div>
        {routeDirty ? (
          <Button variant="primary" size="sm" disabled={routeSaving} onClick={onSaveRoutes}>
            {routeSaving ? 'Saving…' : 'Save routes'}
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        {FEATURE_OPTIONS.map((feat) => {
          const currentRoute = routes[feat.id] ?? { provider: '', model: '' };
          const defaultLabel = status?.ai?.activeProvider
            ? (providers.find((p) => p.id === status?.ai?.activeProvider)?.label ??
              status?.ai?.activeProvider)
            : 'Platform';
          return (
            <div
              key={feat.id}
              className="min-w-0 rounded-md border border-border-default bg-surface-100 p-3 space-y-2"
            >
              <div className="font-semibold text-xs text-ink">{feat.label}</div>
              <p className={cn('text-ink3', chromeText.xs)}>{feat.description}</p>
              <div className="space-y-1 pt-1">
                <label
                  htmlFor={`${ids}-route-${feat.id}-provider`}
                  className={cn('font-medium text-ink2 block', chromeText.xs)}
                >
                  Provider
                </label>
                <select
                  id={`${ids}-route-${feat.id}-provider`}
                  className={cn(integrationInputClass, 'w-full text-xs')}
                  value={currentRoute.provider}
                  disabled={locked}
                  onChange={(e) => {
                    const val = e.target.value;
                    onChangeRoutes((prev) => ({
                      ...prev,
                      [feat.id]: {
                        provider: val,
                        model: val ? (prev[feat.id]?.model ?? '') : '',
                      },
                    }));
                  }}
                >
                  <option value="">Follow Default ({defaultLabel})</option>
                  {connectedProviders.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.label}
                    </option>
                  ))}
                </select>
              </div>
              {currentRoute.provider &&
              status?.ai?.disabledProviders?.includes(currentRoute.provider) ? (
                <p className={cn('text-warn font-medium flex items-center gap-1', chromeText.xs)}>
                  <AlertTriangleIcon className="size-3 shrink-0" />
                  Provider disabled by admin.
                </p>
              ) : null}
              {currentRoute.provider ? (
                <div className="space-y-1 pt-1">
                  <label
                    htmlFor={`${ids}-route-${feat.id}-model`}
                    className={cn('font-medium text-ink2 block', chromeText.xs)}
                  >
                    Model override (optional)
                  </label>
                  <input
                    id={`${ids}-route-${feat.id}-model`}
                    className={cn(integrationInputClass, 'w-full text-xs')}
                    value={currentRoute.model}
                    placeholder={
                      providers.find((p) => p.id === currentRoute.provider)?.defaultModel
                    }
                    disabled={locked}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChangeRoutes((prev) => ({
                        ...prev,
                        [feat.id]: {
                          provider: currentRoute.provider,
                          model: val,
                        },
                      }));
                    }}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <IntegrationMessage error={routeError} success={routeSuccess} />
    </div>
  );
}

export function AiProviderActionBar({
  showEditor,
  locked,
  requirePro,
  busy,
  busyAction,
  isSelectedDisabled,
  keyOptional,
  apiKey,
  modelValid,
  isCustomOrLocal,
  baseUrl,
  defaultBaseUrl,
  configured,
  active,
  manageOpen,
  confirmRemove,
  onSaveSettings,
  onVerify,
  onActivate,
  onRemove,
}: {
  showEditor: boolean;
  locked: boolean;
  requirePro: () => boolean;
  busy: boolean;
  busyAction: string | null;
  isSelectedDisabled: boolean;
  keyOptional: boolean;
  apiKey: string;
  modelValid: boolean;
  isCustomOrLocal: boolean;
  baseUrl: string;
  defaultBaseUrl?: string | undefined;
  configured: boolean;
  active: boolean;
  manageOpen: boolean;
  confirmRemove: boolean;
  onSaveSettings: () => void;
  onVerify: () => void;
  onActivate: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="-mx-3.5 -mb-3.5 flex flex-wrap gap-2 border-t border-border-default bg-surface-75 px-3.5 py-2.5 rounded-b-[var(--pf-radius)]">
      {showEditor ? (
        <ProActionButton
          type="submit"
          variant="primary"
          locked={locked}
          requirePro={requirePro}
          loading={busyAction === 'connect'}
          disabled={
            busy ||
            isSelectedDisabled ||
            (!locked &&
              ((!keyOptional && !apiKey.trim()) ||
                !modelValid ||
                (isCustomOrLocal && !(baseUrl.trim() || defaultBaseUrl))))
          }
        >
          {configured
            ? isCustomOrLocal
              ? 'Update endpoint'
              : 'Replace key'
            : isCustomOrLocal
              ? 'Connect endpoint'
              : 'Connect key'}
        </ProActionButton>
      ) : null}
      {configured && manageOpen ? (
        <ProActionButton
          locked={locked}
          requirePro={requirePro}
          disabled={busy || (!locked && !modelValid)}
          onClick={onSaveSettings}
        >
          {isCustomOrLocal ? 'Save settings' : 'Update model'}
        </ProActionButton>
      ) : null}
      {configured ? (
        <ProActionButton
          locked={locked}
          requirePro={requirePro}
          loading={busyAction === 'verify'}
          disabled={busy}
          onClick={onVerify}
        >
          Verify saved connection
        </ProActionButton>
      ) : null}
      {configured && !active ? (
        <ProActionButton
          locked={locked}
          requirePro={requirePro}
          disabled={busy || isSelectedDisabled}
          onClick={onActivate}
        >
          Use for AI
        </ProActionButton>
      ) : null}
      {configured && manageOpen ? (
        <Button variant="danger" disabled={busy} onClick={onRemove}>
          <Trash2Icon className="size-3.5" aria-hidden />
          {confirmRemove ? 'Confirm remove' : 'Remove key'}
        </Button>
      ) : null}
    </div>
  );
}

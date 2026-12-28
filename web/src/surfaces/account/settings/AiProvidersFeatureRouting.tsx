import { AlertTriangleIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import {
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormCardHeader,
  FormItemLayout,
} from '@linearbits/sdk/ui';
import { Button } from '@linearbits/shared/ui/formControls';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type {
  AIProviderDefinition,
  ProfileIntegrations,
} from '@/platform/api/profileIntegrationsApi';
import { IntegrationMessage, ProActionButton, integrationInputClass } from './integrationsUi';

const FEATURE_OPTIONS = [
  {
    id: 'coach',
    label: 'AI Coach',
    description: 'Powers AI Coach chat, Learn hints, and MCP tool execution.',
  },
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
  onCancelRoutes,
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
  onCancelRoutes: () => void;
  onChangeRoutes: (
    updater: (
      prev: Record<string, { provider: string; model: string }>,
    ) => Record<string, { provider: string; model: string }>,
  ) => void;
}) {
  return (
    <FormCard>
      <FormCardHeader
        icon={<SparklesIcon className="size-3.5 text-brand" aria-hidden />}
        title="Per-feature AI routing"
        description="Send a feature to another provider or model. The rest follow your default provider."
      />
      <FormCardContent>
        {FEATURE_OPTIONS.map((feat) => {
          const currentRoute = routes[feat.id] ?? { provider: '', model: '' };
          const defaultLabel = status?.ai?.activeProvider
            ? (providers.find((p) => p.id === status?.ai?.activeProvider)?.label ??
              status?.ai?.activeProvider)
            : 'Platform';
          return (
            <FormItemLayout
              key={feat.id}
              layout="horizontal"
              label={feat.label}
              htmlFor={`${ids}-route-${feat.id}-provider`}
              description={feat.description}
            >
              <div className="space-y-2">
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
            </FormItemLayout>
          );
        })}
        {routeError || routeSuccess ? (
          <div>
            <IntegrationMessage error={routeError} success={routeSuccess} />
          </div>
        ) : null}
      </FormCardContent>
      <FormCardFooter dirty={routeDirty}>
        {routeDirty ? (
          <Button variant="ghost" size="sm" disabled={routeSaving} onClick={onCancelRoutes}>
            Cancel
          </Button>
        ) : null}
        <Button
          variant="primary"
          size="sm"
          disabled={routeSaving || !routeDirty}
          onClick={onSaveRoutes}
        >
          {routeSaving ? 'Saving…' : 'Save routes'}
        </Button>
      </FormCardFooter>
    </FormCard>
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

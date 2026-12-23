import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LockKeyholeIcon, SparklesIcon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { DataInput } from '@linearbits/design/ui/DataInput';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { Button } from '@/components/shared/formControls';
import { describeAllowance, resolvePlanAllowance } from '@/lib/billing/planAllowances';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  activateAIProvider,
  AI_PROVIDER_CATALOG,
  connectAIProvider,
  DEFAULT_CUSTOM_ENDPOINT_PRESETS,
  disconnectAIProvider,
  isCustomEndpointProvider,
  isKeyOptionalProvider,
  updateAIFeatureRoutes,
  updateAIProviderModel,
  verifyAIProvider,
  type AIFeatureRouteConfig,
  type AIProviderDefinition,
  type AIProviderId,
  type CustomEndpointPreset,
  type ProfileIntegrations,
  type ProfileIntegrationsResult,
} from '@/platform/api/profileIntegrationsApi';
import {
  detectProviderFromKey,
  normalizePastedApiKey,
  useProviderKeyHandoff,
  validateKeyFormatHint,
} from '@/components/shared/aiKeyProviders';
import { ProviderKeyHandoffSteps } from '@/components/shared/ProviderKeyHandoffSteps';
import {
  IntegrationMessage,
  IntegrationPanel,
  ProActionButton,
  ProviderTile,
  integrationInputClass,
} from './integrationsUi';
import { providerStatusFor } from './aiProviderStatus';
import { AiProviderActionBar, AiProvidersFeatureRouting } from './AiProvidersFeatureRouting';

const SAVE_FAILED = 'Could not save that change. Try again.';
type ProviderAction = 'connect' | 'verify' | 'model' | 'activate' | 'platform' | 'remove';

/**
 * Bring-your-own-key AI providers. The active provider runs AI Coach and the
 * Jobs AI tools on the learner's own account instead of ours.
 */
export function AiProvidersPanel({
  status,
  catalog,
  customPresets,
  localEndpointsAllowed = false,
  locked,
  requirePro,
  onChange,
}: {
  status: ProfileIntegrations | null;
  catalog: AIProviderDefinition[] | null;
  customPresets?: CustomEndpointPreset[] | null;
  localEndpointsAllowed?: boolean;
  locked: boolean;
  requirePro: () => boolean;
  onChange: (next: ProfileIntegrations) => void;
}) {
  const ids = useId().replace(/:/g, '');
  const providers = catalog?.length ? catalog : AI_PROVIDER_CATALOG;
  const presets = customPresets?.length ? customPresets : DEFAULT_CUSTOM_ENDPOINT_PRESETS;
  // Pro's managed AI allowance from the billing catalog (Usage limits), never a
  // hand-typed number; without one the card names the feature alone.
  const proAi = resolvePlanAllowance(
    useOptionalEntitlements()?.fullCatalog?.plans,
    'pro',
    'ai_requests',
  );
  const proAiReplies =
    proAi && proAi.limit !== 0
      ? describeAllowance(proAi, ['AI Coach reply', 'AI Coach replies'])
      : null;
  const [selectedId, setSelectedId] = useState<AIProviderId>(
    () =>
      status?.ai?.activeProvider ??
      status?.ai?.providers.find((provider) => provider.configured)?.provider ??
      'openai',
  );
  const selectedByUser = useRef(false);
  const preferredId =
    status?.ai?.activeProvider ??
    status?.ai?.providers.find((provider) => provider.configured)?.provider;
  useEffect(() => {
    if (!selectedByUser.current && preferredId) setSelectedId(preferredId);
  }, [preferredId]);
  const selected = providers.find(({ id }) => id === selectedId) ?? providers[0]!;
  const current = useMemo(() => providerStatusFor(status, selected), [selected, status]);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(current.model);
  const [baseUrl, setBaseUrl] = useState('');
  const [label, setLabel] = useState('');
  const selectedEditor = useRef(selected.id);
  const modelEdited = useRef(false);
  const urlEdited = useRef(false);
  const labelEdited = useRef(false);
  const isCustomOrLocal = isCustomEndpointProvider(selected.id);
  const keyOptional = isKeyOptionalProvider(selected.id);
  const localBlocked = selected.category === 'local' && !localEndpointsAllowed;
  const [busyAction, setBusyAction] = useState<ProviderAction | null>(null);
  const busy = busyAction !== null;
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isSelectedDisabled = Boolean(status?.ai?.disabledProviders?.includes(selected.id));

  // Feature routing state
  const [routes, setRoutes] = useState<Record<string, AIFeatureRouteConfig>>(
    () => status?.ai?.routes ?? {},
  );
  const [routeDirty, setRouteDirty] = useState(false);
  const [routeSaving, setRouteSaving] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [routeSuccess, setRouteSuccess] = useState('');

  useEffect(() => {
    if (!routeDirty) {
      setRoutes(status?.ai?.routes ?? {});
    }
  }, [status?.ai?.routes, routeDirty]);

  const connectedProviders = useMemo(() => {
    return providers.filter((p) => {
      const s = providerStatusFor(status, p);
      return s.configured && !status?.ai?.disabledProviders?.includes(p.id);
    });
  }, [providers, status]);

  const saveRoutes = async () => {
    setRouteSaving(true);
    setRouteError('');
    setRouteSuccess('');
    try {
      const result = await updateAIFeatureRoutes(routes);
      if (!result.ok) {
        setRouteError(humanizeRequestError(result, SAVE_FAILED));
        return;
      }
      onChange(result.data);
      setRouteDirty(false);
      setRouteSuccess('Feature AI routing saved.');
    } catch {
      setRouteError(SAVE_FAILED);
    } finally {
      setRouteSaving(false);
    }
  };

  useEffect(() => {
    const savedRow = status?.ai?.providers.find((p) => p.provider === selected.id);
    if (selectedEditor.current !== selected.id) {
      selectedEditor.current = selected.id;
      modelEdited.current = false;
      urlEdited.current = false;
      labelEdited.current = false;
      setApiKey('');
      setModel(current.model);
      setBaseUrl(savedRow?.baseUrl || selected.defaultBaseUrl || '');
      setLabel(savedRow?.label || '');
      setConfirmRemove(false);
      setManageOpen(false);
    } else {
      if (!modelEdited.current) setModel(current.model);
      if (!urlEdited.current) setBaseUrl(savedRow?.baseUrl || selected.defaultBaseUrl || '');
      if (!labelEdited.current) setLabel(savedRow?.label || '');
    }
  }, [current.model, selected.defaultBaseUrl, selected.id, status?.ai?.providers]);

  const trimmedModel = model.trim();
  const modelValid = trimmedModel.length > 0 && !/\s/.test(trimmedModel);
  const hint = current.hint?.replace(/^•+/, '');
  const showEditor = !current.configured || manageOpen;

  const run = async (
    action: () => Promise<ProfileIntegrationsResult>,
    message: string,
    actionName: ProviderAction,
  ): Promise<void> => {
    setBusyAction(actionName);
    setError('');
    setSuccess('');
    try {
      const result = await action();
      if (!result.ok) {
        setError(humanizeRequestError(result, SAVE_FAILED));
        return;
      }
      onChange(result.data);
      if (actionName === 'connect' || actionName === 'remove') setApiKey('');
      if (actionName === 'connect' || actionName === 'model' || actionName === 'remove') {
        modelEdited.current = false;
        setManageOpen(false);
      }
      setSuccess(message);
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setBusyAction(null);
    }
  };

  const connectKey = (rawKey: string, fallback: AIProviderId) => {
    const key = normalizePastedApiKey(rawKey);
    const detected = detectProviderFromKey(key);
    const providerId =
      detected && !status?.ai?.disabledProviders?.includes(detected) ? detected : fallback;
    const definition = providers.find(({ id }) => id === providerId);
    if (!definition || validateKeyFormatHint(providerId, key)) return false;
    if (providerId !== selected.id) {
      selectedByUser.current = true;
      setSelectedId(providerId);
    }
    const nextModel =
      providerId === selected.id && modelValid
        ? trimmedModel
        : providerStatusFor(status, definition).model || definition.defaultModel;
    void run(
      () => connectAIProvider({ provider: providerId, apiKey: key, model: nextModel }),
      `${definition.label} connected. Select Use for AI to run on this provider.`,
      'connect',
    );
    return true;
  };

  const handoff = useProviderKeyHandoff((key, provider) => {
    if (busy || locked) return;
    connectKey(key, provider);
  });

  const pasteFromClipboard = () => {
    const read = navigator.clipboard?.readText?.bind(navigator.clipboard);
    if (!read) {
      setError('Paste the key into the field with ⌘V / Ctrl+V.');
      return;
    }
    read()
      .then((text) => {
        const key = normalizePastedApiKey(text);
        if (!key) {
          setError('Your clipboard is empty. Copy the key first.');
          return;
        }
        setApiKey(key);
        if (!connectKey(key, selected.id)) {
          setError(
            validateKeyFormatHint(detectProviderFromKey(key) ?? selected.id, key) ??
              `That doesn't look like a ${selected.label} key.`,
          );
        }
      })
      .catch(() => setError('Clipboard access was blocked. Paste with ⌘V / Ctrl+V instead.'));
  };

  const remove = () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    setConfirmRemove(false);
    void run(
      () => disconnectAIProvider(selected.id),
      current.active
        ? `${selected.label} key removed. Your own AI is no longer active.`
        : `${selected.label} key removed.`,
      'remove',
    );
  };

  return (
    <IntegrationPanel
      titleId={`${ids}-title`}
      icon={SparklesIcon}
      title="AI providers"
      description="Bring your own key. AI Coach and the Jobs AI tools run on the active provider instead of ours."
    >
      <div className="pf-inset flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_11rem]">
            <strong className="text-xs text-ink">LinearBits platform AI</strong>
            <p className={cn('text-ink3', chromeText.xs)}>
              AI Coach uses the platform account when your plan includes AI. Jobs AI tools run only
              on your own active key (staff excepted). Saved keys stay connected.
            </p>
          </div>
          {status?.ai?.activeProvider ? (
            <ProActionButton
              locked={locked}
              requirePro={requirePro}
              disabled={busy}
              aria-busy={busy}
              onClick={() =>
                void run(
                  () => activateAIProvider('platform'),
                  'Platform AI is selected. Your provider keys remain saved; Jobs AI tools need one turned back on.',
                  'platform',
                )
              }
            >
              Use platform AI
            </ProActionButton>
          ) : (
            <span className="rounded-full border border-edge px-2 py-1 text-xs text-ink2">
              Selected
            </span>
          )}
        </div>
        <div
          data-testid="ai-byok-vs-cloud-pro-card"
          className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] rounded-md border border-border-default bg-surface-75 p-2.5 text-2xs"
        >
          <div>
            <strong className="text-good">Open-Source BYOK (Always Free)</strong>
            <p className="text-ink3">
              Your own Claude, ChatGPT, Gemini, DeepSeek, Ollama, LM Studio, or any
              OpenAI-compatible endpoint runs directly without consuming LinearBits daily quotas.
            </p>
          </div>
          <div>
            <strong className="text-accent">Managed Cloud Pro (Zero-Key Setup)</strong>
            <p className="text-ink3">
              {`${
                proAiReplies
                  ? `Pro includes ${proAiReplies} for Coach and mistake diagnoses`
                  : 'Pro includes managed AI Coach and mistake diagnoses'
              }, plus hosted job-specific résumé & cover-letter drafts.`}
            </p>
          </div>
        </div>
      </div>
      <div
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2"
        aria-label="AI providers"
        role="group"
      >
        {providers.map((definition) => {
          const providerStatus = providerStatusFor(status, definition);
          return (
            <ProviderTile
              key={definition.id}
              controls={`${ids}-form`}
              label={definition.label}
              description={definition.description}
              selected={definition.id === selected.id}
              configured={providerStatus.configured}
              active={providerStatus.active && providerStatus.configured}
              disabled={busy}
              notice={
                status?.ai?.disabledProviders?.includes(definition.id)
                  ? 'Disabled by administrator'
                  : undefined
              }
              onSelect={() => {
                selectedByUser.current = true;
                setSelectedId(definition.id);
                setManageOpen(false);
                setError('');
                setSuccess('');
                // Never pop open an external browser tab unexpectedly on tile click;
                // users click "Open key page" inside the guide steps.
                handoff.reset();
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
          if (busy) return;
          if (locked) {
            requirePro();
            return;
          }
          void run(
            () =>
              connectAIProvider({
                provider: selected.id,
                apiKey,
                model: trimmedModel,
                ...(isCustomOrLocal
                  ? { baseUrl: baseUrl.trim() || selected.defaultBaseUrl || '' }
                  : {}),
                ...(isCustomOrLocal ? { label: label.trim() } : {}),
              }),
            current.configured
              ? `${selected.label} connection updated. Your active provider is unchanged.`
              : `${selected.label} connected. Select Use for AI to run on this provider.`,
            'connect',
          );
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 id={`${ids}-provider`} className="pf-card__title">
              {selected.label}
            </h4>
            <p className={cn('text-ink3', chromeText.xs)}>
              {current.configured
                ? `${
                    hint
                      ? `Saved key ending ${hint}`
                      : isCustomOrLocal
                        ? 'Saved endpoint'
                        : 'Saved key (hidden)'
                  } · model ${current.model}${current.active ? ' · active' : ''}`
                : isCustomOrLocal
                  ? 'No endpoint saved for this provider.'
                  : 'No key saved for this provider.'}
            </p>
          </div>
          {current.configured ? (
            <Button
              variant="quiet"
              size="sm"
              disabled={busy}
              aria-expanded={manageOpen}
              aria-controls={manageOpen ? `${ids}-editor` : undefined}
              onClick={() => {
                setManageOpen((open) => !open);
                setConfirmRemove(false);
              }}
            >
              {manageOpen ? 'Done managing' : 'Manage connection'}
            </Button>
          ) : null}
        </div>
        {isSelectedDisabled ? (
          <Admonition
            type="warning"
            layout="vertical"
            description="This provider has been disabled by the platform administrator and cannot be connected or used."
          />
        ) : null}
        {showEditor && !isSelectedDisabled ? (
          <div id={`${ids}-editor`} className="space-y-3.5">
            {localBlocked ? (
              <Admonition
                type="note"
                layout="vertical"
                description="This hosted server cannot reach localhost on your machine. Use a public HTTPS tunnel URL, or run locally with ALLOW_LOCAL_LLM_ENDPOINTS=true."
              />
            ) : null}
            {isCustomOrLocal ? (
              <div className="space-y-2.5">
                {selected.id === 'custom' && presets.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((preset) => (
                      <button
                        tabIndex={busy ? -1 : 0}
                        key={preset.id}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          urlEdited.current = true;
                          modelEdited.current = true;
                          labelEdited.current = true;
                          setBaseUrl(preset.baseUrl);
                          setModel(preset.defaultModel);
                          setLabel(preset.label);
                        }}
                        className="rounded-md border border-edge bg-panel2 px-2 py-1 text-2xs font-medium text-ink hover:bg-panel"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-ink2">
                  Base URL (OpenAI-compatible)
                  <input
                    className={integrationInputClass}
                    type="url"
                    value={baseUrl}
                    placeholder={selected.defaultBaseUrl || 'https://api.together.xyz/v1'}
                    spellCheck={false}
                    disabled={busy}
                    onChange={(event) => {
                      urlEdited.current = true;
                      setBaseUrl(event.target.value);
                    }}
                  />
                </label>
                {selected.id === 'custom' ? (
                  <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-ink2">
                    Display name (optional)
                    <input
                      className={integrationInputClass}
                      value={label}
                      placeholder="e.g. Together AI, Azure Gateway, Home vLLM"
                      disabled={busy}
                      onChange={(event) => {
                        labelEdited.current = true;
                        setLabel(event.target.value);
                      }}
                    />
                  </label>
                ) : null}
                <div className="grid min-w-0 gap-1.5">
                  <label htmlFor={`${ids}-api-key`} className="text-xs font-semibold text-ink2">
                    {selected.label} API key{keyOptional ? ' (optional)' : ''}
                  </label>
                  <DataInput
                    id={`${ids}-api-key`}
                    reveal
                    mono
                    value={apiKey}
                    placeholder={
                      current.configured ? 'Paste a new key to replace' : selected.keyPlaceholder
                    }
                    autoComplete="new-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                    onChange={(event) => setApiKey(event.target.value)}
                  />
                </div>
              </div>
            ) : (
              <ProviderKeyHandoffSteps
                provider={selected.id}
                label={selected.label}
                handoff={handoff}
                configured={current.configured}
                connecting={busyAction === 'connect'}
                disabled={busy}
                onPasteFromClipboard={locked ? undefined : pasteFromClipboard}
              >
                <div className="grid min-w-0 gap-1.5">
                  <label htmlFor={`${ids}-api-key`} className="text-xs font-semibold text-ink2">
                    {selected.label} API key
                  </label>
                  <DataInput
                    id={`${ids}-api-key`}
                    reveal
                    mono
                    value={apiKey}
                    placeholder={
                      current.configured ? 'Paste a new key to replace' : selected.keyPlaceholder
                    }
                    autoComplete="new-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                    onChange={(event) => setApiKey(event.target.value)}
                    onPaste={(event) => {
                      if (locked) return;
                      const text = event.clipboardData.getData('text');
                      if (connectKey(text, selected.id)) {
                        event.preventDefault();
                        setApiKey(normalizePastedApiKey(text));
                      }
                    }}
                  />
                </div>
              </ProviderKeyHandoffSteps>
            )}
            <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-ink2 max-w-80">
              Model
              <input
                className={integrationInputClass}
                value={model}
                list={`${ids}-models`}
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                aria-invalid={Boolean(model) && !modelValid}
                aria-describedby={`${ids}-model-hint`}
                onChange={(event) => {
                  modelEdited.current = true;
                  setModel(event.target.value);
                }}
              />
              <datalist id={`${ids}-models`}>
                {(selected.suggestedModels?.length
                  ? selected.suggestedModels
                  : [selected.defaultModel]
                ).map((candidate) => (
                  <option key={candidate} value={candidate} />
                ))}
              </datalist>
            </label>
            <p id={`${ids}-model-hint`} className={cn('text-ink3', chromeText.xs)}>
              {model && !modelValid
                ? 'Enter a model id without spaces.'
                : `Recommended model: ${selected.defaultModel}.`}
            </p>
            <p className={cn('flex items-start gap-1.5 text-ink3', chromeText.xs)}>
              <LockKeyholeIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
              Keys are encrypted on the server and never sent back to this browser. Checking a new
              key and model can take up to 20 seconds.
            </p>
          </div>
        ) : null}
        <IntegrationMessage error={error} success={success} />
        <AiProviderActionBar
          showEditor={showEditor}
          locked={locked}
          requirePro={requirePro}
          busy={busy}
          busyAction={busyAction}
          isSelectedDisabled={isSelectedDisabled}
          keyOptional={keyOptional}
          apiKey={apiKey}
          modelValid={modelValid}
          isCustomOrLocal={isCustomOrLocal}
          baseUrl={baseUrl}
          defaultBaseUrl={selected.defaultBaseUrl}
          configured={current.configured}
          active={current.active}
          manageOpen={manageOpen}
          confirmRemove={confirmRemove}
          onSaveSettings={() =>
            void run(
              () =>
                updateAIProviderModel(
                  selected.id,
                  trimmedModel,
                  isCustomOrLocal ? { baseUrl: baseUrl.trim(), label: label.trim() } : undefined,
                ),
              `${selected.label} now uses ${trimmedModel}.`,
              'model',
            )
          }
          onVerify={() =>
            void run(
              () => verifyAIProvider(selected.id),
              `${selected.label} saved key and model verified.`,
              'verify',
            )
          }
          onActivate={() =>
            void run(
              () => activateAIProvider(selected.id),
              `${selected.label} is now the active provider.`,
              'activate',
            )
          }
          onRemove={remove}
        />
      </form>

      <AiProvidersFeatureRouting
        ids={ids}
        status={status}
        providers={providers}
        connectedProviders={connectedProviders}
        routes={routes}
        locked={locked}
        routeDirty={routeDirty}
        routeSaving={routeSaving}
        routeError={routeError}
        routeSuccess={routeSuccess}
        onSaveRoutes={() => void saveRoutes()}
        onChangeRoutes={(updater) => {
          setRoutes(updater);
          setRouteDirty(true);
        }}
      />
    </IntegrationPanel>
  );
}

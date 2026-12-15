import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, LockKeyhole, Sparkles, Trash2 } from 'lucide-react';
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
  disconnectAIProvider,
  updateAIFeatureRoutes,
  updateAIProviderModel,
  verifyAIProvider,
  type AIFeatureRouteConfig,
  type AIProviderDefinition,
  type AIProviderId,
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

const SAVE_FAILED = 'Could not save that change. Try again.';
type ProviderAction = 'connect' | 'verify' | 'model' | 'activate' | 'platform' | 'remove';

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

/**
 * Bring-your-own-key AI providers. The active provider runs AI Coach and the
 * Jobs AI tools on the learner's own account instead of ours.
 */
export function AiProvidersPanel({
  status,
  catalog,
  locked,
  requirePro,
  onChange,
}: {
  status: ProfileIntegrations | null;
  catalog: AIProviderDefinition[] | null;
  locked: boolean;
  requirePro: () => boolean;
  onChange: (next: ProfileIntegrations) => void;
}) {
  const ids = useId().replace(/:/g, '');
  const providers = catalog?.length ? catalog : AI_PROVIDER_CATALOG;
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
  const selectedEditor = useRef(selected.id);
  const modelEdited = useRef(false);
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
    if (selectedEditor.current !== selected.id) {
      selectedEditor.current = selected.id;
      modelEdited.current = false;
      setApiKey('');
      setModel(current.model);
      setConfirmRemove(false);
      setManageOpen(false);
    } else if (!modelEdited.current) {
      setModel(current.model);
    }
  }, [current.model, selected.id]);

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
      icon={Sparkles}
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
          className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] rounded-md border border-edge bg-panel2/50 p-2.5 text-2xs"
        >
          <div>
            <strong className="text-good">Open-Source BYOK (Always Free)</strong>
            <p className="text-ink3">
              Your own OpenAI, Gemini, Anthropic, or Grok keys run directly without consuming
              LinearBits daily quotas.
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
                const off = status?.ai?.disabledProviders?.includes(definition.id);
                if (!providerStatus.configured && !off && !locked) {
                  handoff.start(definition.id);
                } else {
                  handoff.reset();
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
          if (busy) return;
          if (locked) {
            requirePro();
            return;
          }
          void run(
            () => connectAIProvider({ provider: selected.id, apiKey, model: trimmedModel }),
            current.configured
              ? `${selected.label} key replaced. Your active provider is unchanged.`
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
                ? `Saved key ${hint ? `ending ${hint}` : '(hidden)'} · model ${current.model}${
                    current.active ? ' · active' : ''
                  }`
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
                <option value={selected.defaultModel} />
              </datalist>
            </label>
            <p id={`${ids}-model-hint`} className={cn('text-ink3', chromeText.xs)}>
              {model && !modelValid
                ? 'Enter a model id without spaces.'
                : `Recommended model: ${selected.defaultModel}.`}
            </p>
            <p className={cn('flex items-start gap-1.5 text-ink3', chromeText.xs)}>
              <LockKeyhole className="mt-0.5 size-3 shrink-0" aria-hidden />
              Keys are encrypted on the server and never sent back to this browser. Checking a new
              key and model can take up to 20 seconds.
            </p>
          </div>
        ) : null}
        <IntegrationMessage error={error} success={success} />
        <div className="flex flex-wrap gap-2 border-t border-edge pt-3.5">
          {showEditor ? (
            <ProActionButton
              type="submit"
              variant="primary"
              locked={locked}
              requirePro={requirePro}
              loading={busyAction === 'connect'}
              disabled={busy || isSelectedDisabled || (!locked && (!apiKey.trim() || !modelValid))}
            >
              {current.configured ? 'Replace key' : 'Connect key'}
            </ProActionButton>
          ) : null}
          {current.configured && manageOpen ? (
            <ProActionButton
              locked={locked}
              requirePro={requirePro}
              disabled={busy || (!locked && (!modelValid || trimmedModel === current.model))}
              onClick={() =>
                void run(
                  () => updateAIProviderModel(selected.id, trimmedModel),
                  `${selected.label} now uses ${trimmedModel}.`,
                  'model',
                )
              }
            >
              Update model
            </ProActionButton>
          ) : null}
          {current.configured ? (
            <ProActionButton
              locked={locked}
              requirePro={requirePro}
              loading={busyAction === 'verify'}
              disabled={busy}
              onClick={() =>
                void run(
                  () => verifyAIProvider(selected.id),
                  `${selected.label} saved key and model verified.`,
                  'verify',
                )
              }
            >
              Verify saved connection
            </ProActionButton>
          ) : null}
          {current.configured && !current.active ? (
            <ProActionButton
              locked={locked}
              requirePro={requirePro}
              disabled={busy || isSelectedDisabled}
              onClick={() =>
                void run(
                  () => activateAIProvider(selected.id),
                  `${selected.label} is now the active provider.`,
                  'activate',
                )
              }
            >
              Use for AI
            </ProActionButton>
          ) : null}
          {current.configured && manageOpen ? (
            <Button variant="danger" disabled={busy} onClick={remove}>
              <Trash2 className="size-3.5" aria-hidden />
              {confirmRemove ? 'Confirm remove' : 'Remove key'}
            </Button>
          ) : null}
        </div>
      </form>

      {/* Feature Routing Section */}
      <div className="pf-inset space-y-3.5 border-t border-edge pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge pb-2">
          <div>
            <h4 className="pf-card__title flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-brand" />
              Per-feature AI routing
            </h4>
            <p className={cn('text-ink3', chromeText.xs)}>
              Optionally route specific features to different providers or models. Unset features
              follow your default provider.
            </p>
          </div>
          {routeDirty ? (
            <Button
              variant="primary"
              size="sm"
              disabled={routeSaving}
              onClick={() => void saveRoutes()}
            >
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
                className="min-w-0 rounded-md border border-edge bg-panel2/40 p-3 space-y-2"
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
                      setRoutes((prev) => ({
                        ...prev,
                        [feat.id]: {
                          provider: val,
                          model: val ? (prev[feat.id]?.model ?? '') : '',
                        },
                      }));
                      setRouteDirty(true);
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
                  <p
                    className={cn(
                      'text-amber-500 font-medium flex items-center gap-1',
                      chromeText.xs,
                    )}
                  >
                    <AlertTriangle className="size-3 shrink-0" />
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
                        setRoutes((prev) => ({
                          ...prev,
                          [feat.id]: {
                            provider: currentRoute.provider,
                            model: val,
                          },
                        }));
                        setRouteDirty(true);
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
    </IntegrationPanel>
  );
}

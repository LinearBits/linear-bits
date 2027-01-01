import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  Loader2Icon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAuthOptional } from '@/platform/session/authContext';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  AI_PROVIDER_CATALOG,
  connectAIProvider,
  getProfileIntegrations,
  isCustomEndpointProvider,
  isKeyOptionalProvider,
  type AIProviderId,
} from '@/platform/api/profileIntegrationsApi';
import {
  detectProviderFromKey,
  normalizePastedApiKey,
  useProviderKeyHandoff,
  validateKeyFormatHint,
} from '@/components/shared/aiKeyProviders';
import { ProviderKeyHandoffSteps } from '@/components/shared/ProviderKeyHandoffSteps';
import { AI_PROVIDER_CHANGED_EVENT, hasConfiguredAIProvider } from './aiProviderEvents';
import { useCustomEndpointPresets } from './useCustomEndpointPresets';

import {
  AI_KEY_NUDGE_SNOOZE_MS,
  dismissAiKeyNudge,
  isAiKeyNudgeSuppressed,
  resolveAiKeyNudgeSurface,
  snoozeAiKeyNudge,
} from './aiKeyNudgeState';
export {
  AI_KEY_NUDGE_SNOOZE_MS,
  dismissAiKeyNudge,
  isAiKeyNudgeSuppressed,
  resolveAiKeyNudgeSurface,
  snoozeAiKeyNudge,
};

const AI_KEY_QUERY_PREFIX = ['account', 'ai-key-configured'] as const;

export function resetAiKeyNudgeCache(): void {
  queryClient.removeQueries({ queryKey: AI_KEY_QUERY_PREFIX });
}

async function fetchUserHasAiKey(): Promise<boolean> {
  const res = await getProfileIntegrations();
  if (!res.ok) throw new Error('ai-key-check-failed');
  return hasConfiguredAIProvider(res.data);
}

/**
 * A small bottom-right card inviting signed-in members without an AI key to
 * add one: two lines of context, then Connect (an inline form), Remind me
 * later (7-day snooze) or × (never again).
 */
export function AiKeyNudgePopover({
  pathnameOverride,
}: {
  /** Optional pathname override for deterministic tests. */
  pathnameOverride?: string;
} = {}) {
  const auth = useAuthOptional();
  const userId = auth && !auth.isAnonymous && !auth.loading ? (auth.userId ?? '') : '';
  const identityEpoch = auth?.identityEpoch ?? 0;
  const accountKey = userId ? `${identityEpoch}:${userId}` : '';

  // Follows SPA route transitions through the shared address-bar subscription.
  const livePathname = useAppPathname();
  const liveSearch = useAppSearch();
  const pathname = pathnameOverride ?? livePathname;
  const search = pathnameOverride === undefined ? liveSearch : '';

  const surface = useMemo(() => resolveAiKeyNudgeSurface(pathname, search), [pathname, search]);
  const [suppressed, setSuppressed] = useState<boolean>(() =>
    userId ? isAiKeyNudgeSuppressed(userId) : true,
  );
  const [modalOpen, setModalOpen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return Boolean(document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]'));
  });

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const syncModal = () => {
      setModalOpen(
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')),
      );
    };
    syncModal();
    const observer = new MutationObserver(syncModal);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal', 'role'],
    });
    return () => observer.disconnect();
  }, []);
  const aiKeyQuery = useQuery(
    {
      queryKey: [...AI_KEY_QUERY_PREFIX, accountKey],
      enabled: Boolean(accountKey && surface && !suppressed),
      staleTime: Infinity,
      queryFn: async () => fetchUserHasAiKey(),
    },
    queryClient,
  );
  const hasKey = accountKey ? (aiKeyQuery.data ?? null) : null;
  const [view, setView] = useState<'prompt' | 'connect' | 'done'>('prompt');
  const [providerId, setProviderId] = useState<AIProviderId>('openai');
  const customPresets = useCustomEndpointPresets(view === 'connect' && providerId === 'custom');

  // Inline quick-connect form state
  const ids = useId().replace(/:/g, '');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [label, setLabel] = useState('');
  const [model, setModel] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [switchNote, setSwitchNote] = useState('');
  const keyInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const provider = useMemo(
    () => AI_PROVIDER_CATALOG.find((p) => p.id === providerId) ?? AI_PROVIDER_CATALOG[0],
    [providerId],
  );
  const formatHint = useMemo(
    () => validateKeyFormatHint(provider.id, apiKey),
    [provider.id, apiKey],
  );

  useEffect(() => {
    // A cross-tab account switch swaps the identity under a mounted card: the
    // previous account's unsent key and its pending "connected" hide must not
    // carry over to the next one.
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setApiKey('');
    setShowKey(false);
    setSwitchNote('');
    setProviderId('openai');
    if (!userId) {
      setSuppressed(true);
      return;
    }
    setSuppressed(isAiKeyNudgeSuppressed(userId));
    setView('prompt');
    setError(null);
  }, [userId, identityEpoch]);

  useEffect(() => {
    if (typeof window === 'undefined' || !accountKey) return;
    const onChanged = () => {
      void queryClient.invalidateQueries({ queryKey: [...AI_KEY_QUERY_PREFIX, accountKey] });
    };
    window.addEventListener(AI_PROVIDER_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(AI_PROVIDER_CHANGED_EVENT, onChanged);
    };
  }, [accountKey]);

  useEffect(() => {
    if (view === 'connect') {
      keyInputRef.current?.focus();
    }
  }, [view]);

  const handleSnooze = useCallback(() => {
    if (userId) snoozeAiKeyNudge(userId);
    setSuppressed(true);
  }, [userId]);

  const handleDismiss = useCallback(() => {
    if (userId) dismissAiKeyNudge(userId);
    setSuppressed(true);
  }, [userId]);

  const handleKeyChange = (raw: string) => {
    const cleaned = normalizePastedApiKey(raw);
    setApiKey(cleaned);
    setError(null);
    const detected = detectProviderFromKey(cleaned);
    if (detected && detected !== providerId) {
      setProviderId(detected);
      const label = AI_PROVIDER_CATALOG.find((p) => p.id === detected)?.label ?? detected;
      setSwitchNote(`Detected ${label} key.`);
    } else {
      setSwitchNote('');
    }
  };

  const connectWith = async (rawKey: string, targetId: AIProviderId) => {
    const key = normalizePastedApiKey(rawKey);
    const target = AI_PROVIDER_CATALOG.find((p) => p.id === targetId) ?? provider;
    const keyOptional = isKeyOptionalProvider(target.id);
    const isCustom = isCustomEndpointProvider(target.id);
    const effectiveBaseUrl = baseUrl.trim() || target.defaultBaseUrl || '';
    if (saving || (!key && !keyOptional)) return;
    if (isCustom && !effectiveBaseUrl) {
      setError('Enter the OpenAI-compatible base URL first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await connectAIProvider({
        provider: target.id,
        apiKey: key,
        model: model.trim() || target.defaultModel,
        ...(isCustom ? { baseUrl: effectiveBaseUrl } : {}),
        ...(label.trim() ? { label: label.trim() } : {}),
        activate: true,
      });
      if (!res.ok) {
        setError(
          humanizeRequestError(
            res,
            'Could not verify that provider. Check your settings and try again.',
          ),
        );
        return;
      }
      setApiKey('');
      setView('done');
      queryClient.setQueryData([...AI_KEY_QUERY_PREFIX, accountKey], true);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => setView('prompt'), 1800);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not verify that API key. Check the key and try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConnect = (event: React.FormEvent) => {
    event.preventDefault();
    void connectWith(apiKey, provider.id);
  };

  /** Takes a pasted or copied key: switches to its provider and connects. False when it is not a key. */
  const adoptKey = (raw: string, fallback: AIProviderId) => {
    const key = normalizePastedApiKey(raw);
    const target = detectProviderFromKey(key) ?? fallback;
    if (!key || validateKeyFormatHint(target, key)) return false;
    handleKeyChange(key);
    void connectWith(key, target);
    return true;
  };

  const handoff = useProviderKeyHandoff((key, fallback) => {
    if (saving) return;
    adoptKey(key, fallback);
  });

  const pasteFromClipboard = async () => {
    try {
      const text = normalizePastedApiKey((await navigator.clipboard?.readText()) ?? '');
      if (!text) {
        setError('Your clipboard is empty. Copy the key first.');
        return;
      }
      if (!adoptKey(text, provider.id)) {
        handleKeyChange(text);
        setError(validateKeyFormatHint(provider.id, text) ?? 'That does not look like an API key.');
      }
    } catch {
      setError('Clipboard access was blocked. Paste with ⌘V / Ctrl+V instead.');
    }
  };

  if (!userId || !surface || suppressed || modalOpen || (hasKey !== false && view !== 'done')) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="Connect your LLM API key"
      data-testid="ai-key-nudge-popover"
      data-surface={surface.id}
      className={cn(
        // Above the feedback launcher (bottom-right), never over it.
        // Phones get no floating card: it would cover the page; Settings keeps the key setup.
        'ai-key-nudge fixed bottom-[calc(4.25rem+var(--toast-stack-offset,0px)+var(--plan-tray-dock,0px)+env(safe-area-inset-bottom))] end-4 z-[var(--z-chrome,40)] hidden w-[min(22rem,calc(100vw-2rem))] sm:block',
        'max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain',
        'rounded-lg border border-border-overlay bg-panel p-3 text-ink shadow-theme-lg',
      )}
    >
      {view === 'done' ? (
        <div className="flex items-start gap-3 py-1">
          <CheckCircle2Icon className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{provider.label} connected</p>
            <p className="mt-0.5 text-xs text-ink2">AI tools are on across your workspace.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent/12 text-accent">
              <SparklesIcon className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[length:var(--fs-sm,13px)] font-semibold leading-snug text-ink">
                {surface.title}
              </h3>
              <p className="mt-0.5 text-xs leading-snug text-ink3">{surface.description}</p>
            </div>
            <button
              tabIndex={0}
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss AI key prompt"
              title="Don’t show again"
              className="-me-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-ink3 transition-colors hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <XIcon className="size-4" aria-hidden />
            </button>
          </div>

          {view === 'prompt' ? (
            <div className="mt-2.5 flex items-center gap-1.5 ps-[2.375rem]">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setView('connect')}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border-brand bg-primary-solid px-2.5 text-xs font-semibold text-primary-solid-foreground shadow-sm transition-colors hover:bg-primary-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
              >
                <KeyRoundIcon className="size-3.5" aria-hidden />
                Connect key
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={handleSnooze}
                className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg px-2 text-xs font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Remind me later
              </button>
              <span
                className="ms-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-tight,12px)] text-ink3"
                title="Encrypted at rest · used only for your account · switch or revoke anytime"
              >
                <ShieldCheckIcon className="size-3.5 text-good" aria-hidden />
                Private
              </span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConnect(e)} className="mt-3 space-y-2.5">
              <div>
                <label
                  htmlFor={`${ids}-provider`}
                  className="block text-[length:var(--fs-tight,12px)] font-medium text-ink2"
                >
                  AI Provider
                </label>
                <select
                  id={`${ids}-provider`}
                  value={providerId}
                  onChange={(e) => {
                    const nextId = e.target.value as AIProviderId;
                    const nextDef = AI_PROVIDER_CATALOG.find((p) => p.id === nextId);
                    setProviderId(nextId);
                    setBaseUrl(nextDef?.defaultBaseUrl || '');
                    setModel(nextDef?.defaultModel || '');
                    setLabel('');
                    setApiKey('');
                    setSwitchNote('');
                    setError(null);
                    handoff.reset();
                  }}
                  className="mt-1 h-8 w-full rounded-md border border-border-control bg-field px-2.5 text-xs text-ink focus:border-border-brand focus:outline-none"
                >
                  {AI_PROVIDER_CATALOG.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label} ({entry.defaultModel})
                    </option>
                  ))}
                </select>
              </div>

              {isCustomEndpointProvider(provider.id) ? (
                <div className="space-y-1.5">
                  {provider.id === 'custom' ? (
                    <div className="flex flex-wrap gap-1">
                      {customPresets.map((preset) => (
                        <button
                          tabIndex={0}
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setBaseUrl(preset.baseUrl);
                            setModel(preset.defaultModel);
                            setLabel(preset.label);
                            setError(null);
                          }}
                          className="rounded border border-border-control bg-control px-1.5 py-0.5 text-xs font-medium text-ink2 hover:text-ink"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <input
                    type="url"
                    spellCheck={false}
                    value={baseUrl}
                    placeholder={provider.defaultBaseUrl || 'https://api.together.xyz/v1'}
                    aria-label="Base URL"
                    onChange={(e) => {
                      setBaseUrl(e.target.value);
                      setError(null);
                    }}
                    className="h-8 w-full rounded-md border border-border-control bg-field px-2.5 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
                  />
                  <input
                    value={model}
                    spellCheck={false}
                    placeholder={provider.defaultModel}
                    aria-label="Model ID"
                    onChange={(e) => setModel(e.target.value)}
                    className="h-8 w-full rounded-md border border-border-control bg-field px-2.5 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
                  />
                </div>
              ) : null}

              {isCustomEndpointProvider(provider.id) ? (
                <div>
                  <label
                    htmlFor={`${ids}-key`}
                    className="block text-[length:var(--fs-tight,12px)] font-medium text-ink2"
                  >
                    API Key{isKeyOptionalProvider(provider.id) ? ' (optional)' : ''}
                  </label>
                  <div className="relative mt-1">
                    <input
                      ref={keyInputRef}
                      id={`${ids}-key`}
                      type={showKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={provider.keyPlaceholder}
                      value={apiKey}
                      onChange={(e) => handleKeyChange(e.target.value)}
                      className="h-8 w-full rounded-md border border-border-control bg-field ps-2.5 pe-8 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
                    />
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setShowKey((s) => !s)}
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink3 hover:text-ink"
                    >
                      {showKey ? (
                        <EyeOffIcon className="size-3.5" aria-hidden />
                      ) : (
                        <EyeIcon className="size-3.5" aria-hidden />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <ProviderKeyHandoffSteps
                  provider={provider.id}
                  label={provider.label}
                  handoff={handoff}
                  connecting={saving}
                  disabled={saving}
                  onPasteFromClipboard={() => void pasteFromClipboard()}
                >
                  <div>
                    <label
                      htmlFor={`${ids}-key`}
                      className="block text-[length:var(--fs-tight,12px)] font-medium text-ink2"
                    >
                      API Key
                    </label>
                    <div className="relative mt-1">
                      <input
                        ref={keyInputRef}
                        id={`${ids}-key`}
                        type={showKey ? 'text' : 'password'}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={provider.keyPlaceholder}
                        value={apiKey}
                        onChange={(e) => handleKeyChange(e.target.value)}
                        onPaste={(e) => {
                          if (adoptKey(e.clipboardData.getData('text'), provider.id)) {
                            e.preventDefault();
                          }
                        }}
                        className="h-8 w-full rounded-md border border-border-control bg-field ps-2.5 pe-8 font-mono text-xs text-ink placeholder:text-foreground-lighter focus:border-border-brand focus:outline-none"
                      />
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => setShowKey((s) => !s)}
                        aria-label={showKey ? 'Hide API key' : 'Show API key'}
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink3 hover:text-ink"
                      >
                        {showKey ? (
                          <EyeOffIcon className="size-3.5" aria-hidden />
                        ) : (
                          <EyeIcon className="size-3.5" aria-hidden />
                        )}
                      </button>
                    </div>
                    {switchNote ? (
                      <p className="mt-1 text-[length:var(--fs-tight,12px)] text-accent">
                        {switchNote}
                      </p>
                    ) : formatHint ? (
                      <p className="mt-1 text-[length:var(--fs-tight,12px)] text-warn">
                        {formatHint}
                      </p>
                    ) : null}
                  </div>
                </ProviderKeyHandoffSteps>
              )}

              {error ? (
                <p role="alert" className="text-[length:var(--fs-tight,12px)] text-bad">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  tabIndex={0}
                  type="submit"
                  disabled={saving || (!apiKey.trim() && !isKeyOptionalProvider(provider.id))}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-brand bg-primary-solid px-3 text-xs font-semibold text-primary-solid-foreground shadow-sm transition-colors hover:bg-primary-solid-hover disabled:opacity-50"
                >
                  {saving ? <Loader2Icon className="size-3.5 animate-spin" aria-hidden /> : null}
                  {saving ? 'Verifying…' : 'Test & Connect'}
                </button>
                <button
                  tabIndex={saving ? -1 : 0}
                  type="button"
                  onClick={() => {
                    setView('prompt');
                    setError(null);
                  }}
                  disabled={saving}
                  className="inline-flex h-8 items-center rounded-md border border-border-control bg-control px-2.5 text-xs font-medium text-foreground-light hover:border-border-control-hover hover:text-ink"
                >
                  Back
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </aside>
  );
}

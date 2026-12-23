import { LockKeyholeIcon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { DataInput } from '@linearbits/design/ui/DataInput';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type {
  AIProviderDefinition,
  AIProviderId,
  CustomEndpointPreset,
} from '@/platform/api/profileIntegrationsApi';
import {
  normalizePastedApiKey,
  type useProviderKeyHandoff,
} from '@/components/shared/aiKeyProviders';
import { ProviderKeyHandoffSteps } from '@/components/shared/ProviderKeyHandoffSteps';
import { integrationInputClass } from './integrationsUi';

export function AiByokVsCloudCard({ proAiReplies }: { proAiReplies: string | null }) {
  return (
    <div
      data-testid="ai-byok-vs-cloud-pro-card"
      className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] rounded-md border border-border-default bg-surface-75 p-2.5 text-2xs"
    >
      <div>
        <strong className="text-good">Open-Source BYOK (Always Free)</strong>
        <p className="text-ink3">
          Your own Claude, ChatGPT, Gemini, DeepSeek, Ollama, LM Studio, or any OpenAI-compatible
          endpoint runs directly without consuming LinearBits daily quotas.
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
  );
}

export function AiProviderEditorFields({
  ids,
  selected,
  presets,
  localBlocked,
  isCustomOrLocal,
  keyOptional,
  configured,
  busy,
  connecting,
  locked,
  apiKey,
  baseUrl,
  label,
  model,
  modelValid,
  handoff,
  onSelectPreset,
  onBaseUrlChange,
  onLabelChange,
  onApiKeyChange,
  onModelChange,
  onPasteFromClipboard,
  onConnectKey,
}: {
  ids: string;
  selected: AIProviderDefinition;
  presets: readonly CustomEndpointPreset[];
  localBlocked: boolean;
  isCustomOrLocal: boolean;
  keyOptional: boolean;
  configured: boolean;
  busy: boolean;
  connecting: boolean;
  locked: boolean;
  apiKey: string;
  baseUrl: string;
  label: string;
  model: string;
  modelValid: boolean;
  handoff: ReturnType<typeof useProviderKeyHandoff>;
  onSelectPreset: (preset: CustomEndpointPreset) => void;
  onBaseUrlChange: (value: string) => void;
  onLabelChange: (value: string) => void;
  onApiKeyChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onPasteFromClipboard: () => void;
  onConnectKey: (rawKey: string, fallback: AIProviderId) => boolean;
}) {
  return (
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
                  onClick={() => onSelectPreset(preset)}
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
              onChange={(event) => onBaseUrlChange(event.target.value)}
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
                onChange={(event) => onLabelChange(event.target.value)}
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
              placeholder={configured ? 'Paste a new key to replace' : selected.keyPlaceholder}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => onApiKeyChange(event.target.value)}
            />
          </div>
        </div>
      ) : (
        <ProviderKeyHandoffSteps
          provider={selected.id}
          label={selected.label}
          handoff={handoff}
          configured={configured}
          connecting={connecting}
          disabled={busy}
          onPasteFromClipboard={locked ? undefined : onPasteFromClipboard}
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
              placeholder={configured ? 'Paste a new key to replace' : selected.keyPlaceholder}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => onApiKeyChange(event.target.value)}
              onPaste={(event) => {
                if (locked) return;
                const text = event.clipboardData.getData('text');
                if (onConnectKey(text, selected.id)) {
                  event.preventDefault();
                  onApiKeyChange(normalizePastedApiKey(text));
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
          onChange={(event) => onModelChange(event.target.value)}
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
        Keys are encrypted on the server and never sent back to this browser. Checking a new key and
        model can take up to 20 seconds.
      </p>
    </div>
  );
}

import { useId } from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { CheckIcon } from 'lucide-react';
import {
  type ProviderKeyHandoff,
  apiKeyFromClipboardText,
} from '@/components/shared/aiKeyProviders';
import { ProviderKeyHandoffSteps } from '@/components/shared/ProviderKeyHandoffSteps';

/** Where an admin pastes, saves or clears the OpenAI key the copilot generates with. */
export function StudioAIKeyDrawer({
  handoff,
  configured,
  apiKey,
  onApiKeyChange,
  onPasteKey,
  onPasteFromClipboard,
  saving,
  onSave,
  onClear,
  error,
}: {
  handoff: ProviderKeyHandoff;
  configured: boolean;
  apiKey: string;
  onApiKeyChange: (next: string) => void;
  onPasteKey: (key: string) => void;
  onPasteFromClipboard: () => void;
  saving: boolean;
  onSave: () => void;
  onClear: () => void;
  error: string | null;
}) {
  const errorId = useId();
  return (
    <div className="yt-ai-key-drawer" data-testid="openai-key-drawer">
      <ProviderKeyHandoffSteps
        provider="openai"
        label="OpenAI"
        handoff={handoff}
        configured={configured}
        onPasteFromClipboard={onPasteFromClipboard}
      >
        <label className="yt-ai-key-field">
          <span>OpenAI API key (saved to your admin profile and this studio session)</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(e) => onApiKeyChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || !apiKey.trim() || saving)
                return;
              e.preventDefault();
              onSave();
            }}
            {...(error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
            onPaste={(e) => {
              const key = apiKeyFromClipboardText(e.clipboardData.getData('text'), 'openai');
              if (!key) return;
              e.preventDefault();
              onPasteKey(key);
            }}
            placeholder="sk-proj-..."
            aria-label="OpenAI API Key"
            data-testid="openai-api-key-input"
          />
        </label>
      </ProviderKeyHandoffSteps>
      <div className="yt-ai-key-actions">
        <button
          tabIndex={saving ? -1 : 0}
          type="button"
          className="yt-btn yt-btn-primary"
          onClick={onSave}
          disabled={saving}
          aria-busy={saving}
          data-testid="save-openai-key-btn"
        >
          <CheckIcon size={13} aria-hidden="true" /> {saving ? 'Saving key…' : 'Save OpenAI key'}
        </button>
        {configured ? (
          <button
            tabIndex={0}
            type="button"
            className="yt-btn"
            onClick={() => {
              void requestConfirm({
                title: 'Clear saved OpenAI key?',
                body: 'Clear the saved OpenAI key? Paste it again to generate with OpenAI.',
                confirmLabel: 'Clear key',
              }).then((accepted) => {
                if (accepted) onClear();
              });
            }}
          >
            Clear key
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="yt-capture-error" role="alert" data-testid="openai-config-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

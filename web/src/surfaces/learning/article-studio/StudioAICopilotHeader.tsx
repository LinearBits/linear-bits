import { KeyRoundIcon, SparklesIcon, XIcon } from 'lucide-react';
import type { YouTubeStudioAIStatus } from './articleStudioApi';

/** The copilot's title row: which model answers, the model picker, the key drawer and close. */
export function StudioAICopilotHeader({
  status,
  model,
  onModelChange,
  onToggleKey,
  onClose,
}: {
  status: YouTubeStudioAIStatus;
  model: string;
  onModelChange: (model: string) => void;
  onToggleKey: () => void;
  onClose: () => void;
}) {
  return (
    <header className="yt-ai-copilot-header">
      <div className="yt-ai-header-left">
        <span className="yt-ai-badge-icon" aria-hidden="true">
          <SparklesIcon size={15} />
        </span>
        <div>
          <h3>AI copilot</h3>
          <p>
            {status.configured
              ? `Connected to OpenAI (${status.activeModel})${status.keyHint ? ` · Key ${status.keyHint}` : ''}`
              : `OpenAI (${model}) + Built-in Studio Synthesis Active`}
          </p>
        </div>
      </div>

      <div className="yt-ai-header-actions">
        <select
          className="yt-ai-model-select"
          value={model}
          onChange={(e) => onModelChange(e.target.value)}
          aria-label="OpenAI Model"
          data-testid="openai-model-select"
        >
          {status.availableModels.map((m) => (
            <option key={m} value={m}>
              OpenAI · {m}
            </option>
          ))}
        </select>

        <button
          tabIndex={0}
          type="button"
          className={`yt-ai-key-btn ${status.configured ? 'is-configured' : ''}`}
          onClick={onToggleKey}
          data-testid="toggle-openai-key-btn"
        >
          <KeyRoundIcon size={13} aria-hidden="true" />
          <span>{status.configured ? 'API Key Configured' : 'Set OpenAI Key'}</span>
        </button>

        <button
          tabIndex={0}
          type="button"
          className="yt-ai-close-btn"
          onClick={onClose}
          aria-label="Close AI copilot"
        >
          <XIcon size={16} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

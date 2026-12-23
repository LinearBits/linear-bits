import { Fragment } from 'react';
import { Wand2Icon } from 'lucide-react';
import type { StudioAIAction } from './articleStudioApi';

const ACTION_SECTIONS: readonly {
  label: string;
  groups: readonly ('script' | 'bridge' | 'article')[];
}[] = [
  { label: 'YouTube Script Actions', groups: ['script'] },
  { label: 'Cross-Studio Bridge (Scripts ↔ Articles)', groups: ['bridge', 'article'] },
];

const AI_ACTION_OPTIONS: Array<{
  id: StudioAIAction;
  label: string;
  shortDesc: string;
  group: 'script' | 'bridge' | 'article';
}> = [
  {
    id: 'script_polish',
    label: 'Polish Teleprompter Pacing',
    shortDesc: 'Tighten spoken lines (<18 words) and inject [ON CAMERA] / [SCREEN DEMO] cues',
    group: 'script',
  },
  {
    id: 'script_hook',
    label: '3 High-Retention Hooks & Titles',
    shortDesc: 'Generate Contrarian, Interview-Freeze, and Visual Invariant hooks + 5 titles',
    group: 'script',
  },
  {
    id: 'script_merge_flagship',
    label: 'Synthesize v1+v2 → Flagship v4',
    shortDesc: 'Merge Problem Narration + Method Lesson into a 4-chapter Flagship script',
    group: 'script',
  },
  {
    id: 'script_shorts',
    label: 'Extract 3 YouTube Shorts (60s)',
    shortDesc: 'Spin off 3 vertical 9:16 Shorts from the current long-form script',
    group: 'script',
  },
  {
    id: 'script_publish_pack',
    label: 'YouTube SEO & Thumbnail Pack',
    shortDesc: 'Generate SEO description, chapter timestamps, tags, and thumbnail brief',
    group: 'script',
  },
  {
    id: 'script_to_article',
    label: 'Script → Long-Form Article',
    shortDesc: 'Transform the active YouTube script into a structured LinearBits Article',
    group: 'bridge',
  },
  {
    id: 'article_to_script',
    label: 'Article → YouTube Script',
    shortDesc: 'Convert an Articles Studio piece into a camera-ready teleprompter script',
    group: 'bridge',
  },
  {
    id: 'article_copilot',
    label: 'Article Prose & Readiness Review',
    shortDesc: 'Sharpen article prose, invariant thesis, and pre-publish editorial review',
    group: 'article',
  },
];

/** The copilot's left column: what to generate, optional instructions, and Generate. */
export function StudioAIActionColumn({
  selected,
  onSelect,
  prompt,
  onPromptChange,
  generating,
  onGenerate,
}: {
  selected: StudioAIAction;
  onSelect: (action: StudioAIAction) => void;
  prompt: string;
  onPromptChange: (next: string) => void;
  generating: boolean;
  onGenerate: () => void;
}) {
  return (
    <aside className="yt-ai-actions-col">
      {ACTION_SECTIONS.map(({ label, groups }) => (
        <Fragment key={label}>
          <div className="yt-ai-section-label">{label}</div>
          {AI_ACTION_OPTIONS.filter((option) => groups.includes(option.group)).map((opt) => (
            <button
              tabIndex={0}
              key={opt.id}
              type="button"
              className={`yt-ai-action-card ${selected === opt.id ? 'is-active' : ''}`}
              aria-pressed={selected === opt.id}
              onClick={() => onSelect(opt.id)}
              data-testid={`ai-action-${opt.id}`}
            >
              <strong>{opt.label}</strong>
              <span>{opt.shortDesc}</span>
            </button>
          ))}
        </Fragment>
      ))}

      <div className="yt-ai-custom-prompt-box">
        <label>
          <span>Producer or editorial instructions (optional)</span>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing) {
                return;
              }
              e.preventDefault();
              if (!generating) onGenerate();
            }}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            placeholder="e.g. Emphasize why checking the hash map before inserting prevents self-pairing on [3, 3]..."
            aria-label="Custom AI prompt instructions"
          />
        </label>
        <button
          tabIndex={generating ? -1 : 0}
          type="button"
          className="yt-btn yt-btn-primary yt-ai-run-btn"
          onClick={onGenerate}
          disabled={generating}
          aria-busy={generating}
          title="Generate (Ctrl or ⌘ + Enter in the instructions)"
          data-testid="run-openai-generate-btn"
        >
          <Wand2Icon size={14} aria-hidden="true" />
          <span>{generating ? 'Generating…' : 'Generate'}</span>
        </button>
      </div>
    </aside>
  );
}

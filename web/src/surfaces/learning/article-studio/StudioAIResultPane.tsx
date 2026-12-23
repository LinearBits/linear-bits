import {
  ArrowRightLeftIcon,
  CopyIcon,
  FileTextIcon,
  FilmIcon,
  LayersIcon,
  NewspaperIcon,
} from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import type { StudioAIAction, YouTubeStudioAIGenerateResponse } from './articleStudioApi';

export type ScriptVersionPayload = {
  title: string;
  transcript: string;
  versionLabel: string;
  keyConcept?: string;
  youtubeDesc?: string;
  thumbnailIdea?: string;
};

export type NewScriptPayload = {
  title: string;
  transcript: string;
  categoryId: 'flagship' | 'shorts' | 'merged';
  pattern: string;
  keyConcept: string;
};

export type ArticleDraftPayload = {
  title: string;
  subtitle: string;
  markdown: string;
  summary: string;
  invariant: string;
};

/** One generation: what to save it as, then the hooks, titles, Shorts, body and review notes. */
export function StudioAIResultPane({
  result,
  selectedAction,
  scriptPattern,
  applying,
  copied,
  onApply,
  onNotice,
  onCopy,
  onApplyAsNewScriptVersion,
  onCreateNewScript,
  onSendArticleToStudio,
}: {
  result: YouTubeStudioAIGenerateResponse;
  selectedAction: StudioAIAction;
  scriptPattern: string | undefined;
  applying: string | null;
  copied: boolean;
  onApply: (
    key: string,
    apply: () => Promise<void> | void,
    savedMessage: string,
    failedMessage: string,
  ) => void;
  onNotice: (message: string) => void;
  onCopy: (text: string) => void;
  onApplyAsNewScriptVersion?: ((payload: ScriptVersionPayload) => Promise<void> | void) | undefined;
  onCreateNewScript?: ((payload: NewScriptPayload) => Promise<void> | void) | undefined;
  onSendArticleToStudio?: ((payload: ArticleDraftPayload) => void) | undefined;
}) {
  return (
    <div className="yt-ai-result-pane" data-testid="ai-copilot-result-pane">
      <div className="yt-ai-result-header">
        <div>
          <span className="yt-ai-source-pill">
            {result.source === 'openai'
              ? `OpenAI Live · ${result.model}`
              : `Studio AI Synthesis · ${result.model}`}
          </span>
          <h4>{result.title}</h4>
        </div>

        <div className="yt-ai-result-buttons">
          {result.transcript && onApplyAsNewScriptVersion ? (
            <button
              tabIndex={0}
              type="button"
              className="yt-btn yt-btn-primary"
              disabled={applying !== null}
              onClick={() =>
                onApply(
                  'version',
                  () =>
                    onApplyAsNewScriptVersion({
                      title: result.title,
                      transcript: result.transcript || '',
                      versionLabel: `OpenAI · ${selectedAction.replace(/_/g, ' ')}`,
                      ...(result.keyConcept ? { keyConcept: result.keyConcept } : {}),
                      ...(result.youtubeDesc ? { youtubeDesc: result.youtubeDesc } : {}),
                      ...(result.thumbnailIdea ? { thumbnailIdea: result.thumbnailIdea } : {}),
                    }),
                  'Saved as new version snapshot in Script Database!',
                  'Could not save the version.',
                )
              }
              data-testid="apply-ai-script-version-btn"
            >
              <LayersIcon size={13} aria-hidden="true" />{' '}
              {applying === 'version' ? 'Saving version…' : 'Save as New Script Version'}
            </button>
          ) : null}

          {result.articleBody && onSendArticleToStudio ? (
            <button
              tabIndex={0}
              type="button"
              className="yt-btn yt-btn-primary"
              onClick={() => {
                onSendArticleToStudio({
                  title: result.title,
                  subtitle: result.subtitle || '',
                  markdown: result.articleBody || '',
                  summary: result.summary || '',
                  invariant: result.keyConcept || '',
                });
                onNotice('Sent to Articles Studio tab!');
              }}
              data-testid="send-ai-to-articles-btn"
            >
              <NewspaperIcon size={13} aria-hidden="true" /> Open in Articles Studio
            </button>
          ) : null}

          <button
            tabIndex={0}
            type="button"
            className="yt-btn"
            onClick={() =>
              onCopy(
                selectedAction === 'script_to_article' || selectedAction === 'article_copilot'
                  ? result.articleBody || ''
                  : result.transcript || '',
              )
            }
            data-testid="copy-ai-output-btn"
          >
            <CopyIcon size={13} aria-hidden="true" />
            <span>{copied ? 'Copied!' : 'Copy Output'}</span>
          </button>
        </div>
      </div>

      {/* Hooks & Titles Strip */}
      {result.hooks && result.hooks.length > 0 ? (
        <div className="yt-ai-block-card">
          <h5>
            <FilmIcon size={13} aria-hidden="true" /> High-Retention Opening Hooks
          </h5>
          <ul className="yt-ai-hook-list">
            {result.hooks.map((h, i) => (
              <li key={i}>
                <span>Hook {i + 1}:</span> {h}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.titles && result.titles.length > 0 ? (
        <div className="yt-ai-block-card">
          <h5>High-CTR Title Candidates</h5>
          <div className="yt-ai-title-chips">
            {result.titles.map((t, i) => (
              <button
                tabIndex={0}
                key={i}
                type="button"
                className="yt-ai-title-chip"
                onClick={() => onCopy(t)}
                title="Click to copy title"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Shorts Spin-offs */}
      {selectedAction === 'script_shorts' && result.shorts && result.shorts.length > 0 ? (
        <div className="yt-ai-block-card">
          <h5>Extracted 60-Second Vertical Shorts</h5>
          <div className="yt-ai-shorts-grid">
            {result.shorts.map((sh, idx) => (
              <div key={idx} className="yt-ai-short-item">
                <div className="yt-ai-short-head">
                  <strong>{sh.title}</strong>
                  {onCreateNewScript ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="yt-btn yt-btn-sm"
                      disabled={applying !== null}
                      onClick={() =>
                        onApply(
                          `short-${idx}`,
                          () =>
                            onCreateNewScript({
                              title: sh.title,
                              transcript: sh.script,
                              categoryId: 'shorts',
                              pattern: scriptPattern || 'Shorts',
                              keyConcept: result.keyConcept || '',
                            }),
                          `Saved Short "${sh.title}" to Library!`,
                          'Could not save the Short.',
                        )
                      }
                    >
                      {applying === `short-${idx}` ? 'Saving Short…' : '+ Save Short to DB'}
                    </button>
                  ) : null}
                </div>
                <CodeBlock code={sh.script} preClassName="whitespace-pre-wrap p-3 text-xs" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Main Generated Script or Article Markdown */}
      <div className="yt-ai-block-card yt-ai-main-output">
        <h5>
          {selectedAction === 'script_to_article' || selectedAction === 'article_copilot' ? (
            <>
              <NewspaperIcon size={13} aria-hidden="true" /> Generated Article Markdown (Articles
              Studio Ready)
            </>
          ) : (
            <>
              <FileTextIcon size={13} aria-hidden="true" /> Generated Teleprompter Script
            </>
          )}
        </h5>
        <CodeBlock
          code={
            selectedAction === 'script_to_article' || selectedAction === 'article_copilot'
              ? result.articleBody
              : result.transcript
          }
          language={
            selectedAction === 'script_to_article' || selectedAction === 'article_copilot'
              ? 'markdown'
              : undefined
          }
          preClassName="max-h-[28rem] overflow-auto whitespace-pre-wrap p-3 text-xs"
        />
      </div>

      {/* Editorial / Publish Pack Notes */}
      {result.reviewNotes && result.reviewNotes.length > 0 ? (
        <div className="yt-ai-block-card">
          <h5>
            <ArrowRightLeftIcon size={13} aria-hidden="true" /> Producer &amp; Editorial Readiness
            Checklist
          </h5>
          <ul className="yt-ai-review-list">
            {result.reviewNotes.map((n, idx) => (
              <li key={idx}>✓ {n}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

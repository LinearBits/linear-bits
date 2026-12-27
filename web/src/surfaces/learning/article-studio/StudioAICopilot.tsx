import { useEffect, useRef, useState } from 'react';
import { SparklesIcon } from 'lucide-react';
import { writeClipboardText } from '@/platform/clipboard';
import {
  fetchStudioAIStatus,
  generateWithStudioAI,
  saveStudioAIConfig,
  type StudioAIAction,
  type YouTubeStudioAIGenerateResponse,
  type YouTubeStudioAIStatus,
} from './articleStudioApi';
import {
  apiKeyFromClipboardText,
  normalizePastedApiKey,
  useProviderKeyHandoff,
} from '@/components/shared/aiKeyProviders';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  accountQuery,
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { ArticleBoundary } from './ArticleBoundary';
import { StudioAIActionColumn } from './StudioAIActionColumn';
import { StudioAICopilotHeader } from './StudioAICopilotHeader';
import { StudioAIKeyDrawer } from './StudioAIKeyDrawer';
import {
  type ArticleDraftPayload,
  type NewScriptPayload,
  type ScriptVersionPayload,
  StudioAIResultPane,
} from './StudioAIResultPane';
import { useFlash } from './viewerHooks';

interface YouTubeScriptVersion {
  id: string;
  title?: string;
  stage?: string;
  transcript: string;
}

interface YouTubeScriptItem {
  id: string;
  title: string;
  pattern: string;
  difficulty: string;
  keyConcept: string;
  versions?: YouTubeScriptVersion[];
}

const DEFAULT_AI_STATUS: YouTubeStudioAIStatus = {
  configured: false,
  serverConfigured: false,
  profileConfigured: false,
  sessionConfigured: false,
  provider: 'openai',
  activeModel: 'gpt-4o',
  availableModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
};

/** The copilot's key and model status, read again each time the copilot opens. */
function studioAIStatusQuery(
  memberAccountId: string | null | undefined,
): AccountQuery<YouTubeStudioAIStatus> {
  return accountQuery(
    ['learning', 'article-ai-status', memberAccountId ?? null],
    () => fetchStudioAIStatus(memberAccountId),
    { staleTime: 0 },
  );
}

export interface StudioAICopilotProps {
  open: boolean;
  memberAccountId?: string | null | undefined;
  onClose: () => void;
  activeScript?: YouTubeScriptItem | null | undefined;
  activeVersion?: YouTubeScriptVersion | null | undefined;
  initialAction?: StudioAIAction;
  articleContext?: {
    slug: string;
    title: string;
    markdown: string;
    category: string;
  } | null;
  onApplyAsNewScriptVersion?: (payload: ScriptVersionPayload) => Promise<void> | void;
  onCreateNewScript?: (payload: NewScriptPayload) => Promise<void> | void;
  onSendArticleToStudio?: (payload: ArticleDraftPayload) => void;
}

export function StudioAICopilot({
  open,
  memberAccountId,
  onClose,
  activeScript,
  activeVersion,
  initialAction = 'script_polish',
  articleContext,
  onApplyAsNewScriptVersion,
  onCreateNewScript,
  onSendArticleToStudio,
}: StudioAICopilotProps) {
  const identity = useAccountIdentity();
  const statusRead = useAccountQuery(open ? studioAIStatusQuery(memberAccountId) : null);
  const aiStatus = statusRead.data ?? DEFAULT_AI_STATUS;
  // A saved configuration is the status now; a read still on its way is older.
  const setAiStatus = (status: YouTubeStudioAIStatus) => {
    const query = studioAIStatusQuery(memberAccountId);
    void cancelAccountQuery(identity, query).then(() =>
      setAccountQueryData(identity, query, status),
    );
  };
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [selectedModel, setSelectedModel] = useState('gpt-4o');
  const [selectedAction, setSelectedAction] = useState<StudioAIAction>(initialAction);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<YouTubeStudioAIGenerateResponse | null>(null);
  const [copiedFlag, flashCopied] = useFlash(1800);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  // What the server refused (a bad key, the daily limit), shown where it happened.
  const [configError, setConfigError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  // The result save in flight ('version' or a Short's index): one at a time, so a
  // double click cannot write two versions.
  const [applying, setApplying] = useState<string | null>(null);
  const applyingRef = useRef(false);
  const genSeqRef = useRef(0);
  const bannerTimerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // A modal holds the keyboard: focus moves in on open, Tab stays inside,
  // Escape closes, and focus returns to the control that opened it.
  useFocusTrap(open, dialogRef, { onEscape: () => onCloseRef.current() });

  useEffect(() => {
    return () => {
      genSeqRef.current += 1;
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    genSeqRef.current += 1;
    setIsGenerating(false);
    setResult(null);
    setAppliedBanner(null);
  }, [activeScript?.id, activeVersion?.id, articleContext?.slug]);

  useEffect(() => {
    if (!open) {
      genSeqRef.current += 1;
      setIsGenerating(false);
      return;
    }
    setSelectedAction(initialAction);
  }, [open, initialAction, memberAccountId]);

  // Each status the server answers (or a save settles on) picks the model it runs.
  const answeredStatus = statusRead.data;
  const answeredAt = statusRead.dataUpdatedAt;
  useEffect(() => {
    if (answeredStatus?.activeModel) setSelectedModel(answeredStatus.activeModel);
  }, [answeredStatus, answeredAt]);

  // Set once the save handler exists below; a key can only arrive while the drawer is open.
  const saveKeyRef = useRef<((key: string) => void) | null>(null);
  const keyHandoff = useProviderKeyHandoff((key) => {
    setApiKeyInput(key);
    saveKeyRef.current?.(key);
  });

  if (!open) return null;

  const problemVersion = activeScript?.versions?.find((v) => v.stage === 'problem');
  const methodVersion = activeScript?.versions?.find((v) => v.stage === 'method');

  const pasteKeyFromClipboard = async () => {
    try {
      const key = apiKeyFromClipboardText(await navigator.clipboard?.readText(), 'openai');
      if (!key) {
        setConfigError('Copy an OpenAI key (sk-…) first, then paste it here.');
        return;
      }
      setApiKeyInput(key);
      void handleSaveConfig(key);
    } catch {
      setConfigError('Clipboard access was blocked. Paste with ⌘V / Ctrl+V instead.');
    }
  };

  const reportConfigError = (error: unknown) =>
    setConfigError(error instanceof Error ? error.message : 'Could not save the OpenAI settings.');

  const handleSaveConfig = async (rawKey: string = apiKeyInput) => {
    if (savingKey) return;
    setConfigError(null);
    setSavingKey(true);
    let updated: YouTubeStudioAIStatus;
    try {
      updated = await saveStudioAIConfig(
        {
          apiKey: normalizePastedApiKey(rawKey),
          model: selectedModel,
        },
        memberAccountId,
      );
    } catch (error) {
      // The drawer stays open with the typed key so it can be corrected.
      reportConfigError(error);
      return;
    } finally {
      setSavingKey(false);
    }
    setAiStatus(updated);
    setApiKeyInput('');
    setShowKeyConfig(false);
    setAppliedBanner(`OpenAI configuration updated (${updated.activeModel})`);
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      bannerTimerRef.current = null;
      setAppliedBanner(null);
    }, 2500);
  };
  saveKeyRef.current = (key) => void handleSaveConfig(key);

  const handleRunGeneration = async () => {
    const reqSeq = ++genSeqRef.current;
    setIsGenerating(true);
    setAppliedBanner(null);
    setRunError(null);
    try {
      const title =
        articleContext?.title ||
        activeVersion?.title ||
        activeScript?.title ||
        'Two Sum: One-Pass Hash Map';
      const transcript = activeVersion?.transcript || '';
      const response = await generateWithStudioAI(
        {
          action: selectedAction,
          title,
          transcript,
          ...(problemVersion?.transcript ? { problemTranscript: problemVersion.transcript } : {}),
          ...(methodVersion?.transcript ? { methodTranscript: methodVersion.transcript } : {}),
          ...(articleContext?.markdown ? { articleMarkdown: articleContext.markdown } : {}),
          pattern: activeScript?.pattern || articleContext?.category || 'Arrays & Hashing',
          difficulty: activeScript?.difficulty || 'Medium',
          keyConcept: activeScript?.keyConcept || '',
          customPrompt: customPrompt.trim(),
          model: selectedModel,
        },
        memberAccountId,
      );
      if (genSeqRef.current === reqSeq) {
        setResult(response);
      }
    } catch (error) {
      if (genSeqRef.current === reqSeq) {
        setRunError(error instanceof Error ? error.message : 'The AI copilot could not generate.');
      }
    } finally {
      if (genSeqRef.current === reqSeq) {
        setIsGenerating(false);
      }
    }
  };

  const runApply = (
    key: string,
    apply: () => Promise<void> | void,
    savedMessage: string,
    failedMessage: string,
  ) => {
    if (applyingRef.current) return;
    applyingRef.current = true;
    setApplying(key);
    setRunError(null);
    setAppliedBanner(null);
    Promise.resolve()
      .then(apply)
      .then(
        () => setAppliedBanner(savedMessage),
        (error: unknown) => setRunError(error instanceof Error ? error.message : failedMessage),
      )
      .finally(() => {
        applyingRef.current = false;
        setApplying(null);
      });
  };

  const handleCopyOutput = async (text: string) => {
    try {
      await writeClipboardText(text);
      flashCopied();
    } catch {
      setRunError("Couldn't copy to the clipboard. Select the text and copy it instead.");
    }
  };

  return (
    <div
      className="yt-ai-copilot-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="AI copilot"
      data-testid="yt-openai-copilot-modal"
    >
      <div className="yt-ai-copilot-modal" ref={dialogRef}>
        <StudioAICopilotHeader
          status={aiStatus}
          model={selectedModel}
          onModelChange={(model) => {
            setSelectedModel(model);
            setConfigError(null);
            void saveStudioAIConfig({ model }, memberAccountId).then(
              setAiStatus,
              reportConfigError,
            );
          }}
          onToggleKey={() => setShowKeyConfig((v) => !v)}
          onClose={onClose}
        />

        {showKeyConfig ? (
          <StudioAIKeyDrawer
            handoff={keyHandoff}
            configured={aiStatus.configured}
            apiKey={apiKeyInput}
            onApiKeyChange={setApiKeyInput}
            onPasteKey={(key) => {
              setApiKeyInput(key);
              void handleSaveConfig(key);
            }}
            onPasteFromClipboard={() => void pasteKeyFromClipboard()}
            saving={savingKey}
            onSave={() => void handleSaveConfig()}
            onClear={() => {
              setConfigError(null);
              void saveStudioAIConfig({ clear: true, model: selectedModel }, memberAccountId).then(
                setAiStatus,
                reportConfigError,
              );
            }}
            error={configError}
          />
        ) : null}

        {appliedBanner ? (
          <div className="yt-ai-applied-banner" role="status">
            {appliedBanner}
          </div>
        ) : null}
        {runError || (configError && !showKeyConfig) ? (
          <div className="yt-editor-save-error" role="alert" data-testid="ai-copilot-error">
            {runError ?? configError}
          </div>
        ) : null}

        {/* Body Grid: Left Action Selector & Prompt | Right Live Output */}
        <div className="yt-ai-copilot-body">
          <StudioAIActionColumn
            selected={selectedAction}
            onSelect={setSelectedAction}
            prompt={customPrompt}
            onPromptChange={setCustomPrompt}
            generating={isGenerating}
            onGenerate={() => void handleRunGeneration()}
          />

          <section className="yt-ai-output-col">
            {!result ? (
              <div className="yt-ai-empty-state">
                <SparklesIcon size={26} aria-hidden="true" />
                <h4>
                  Working on &ldquo;
                  {activeScript?.title || articleContext?.title || 'Studio'}&rdquo;
                </h4>
                <p>
                  Pick what you need on the left, then <strong>Generate</strong>. Results are
                  offered as a new version or draft; nothing replaces the current script.
                </p>
              </div>
            ) : (
              <ArticleBoundary what="the AI result" resetKeys={[result, selectedAction]}>
                <StudioAIResultPane
                  result={result}
                  selectedAction={selectedAction}
                  scriptPattern={activeScript?.pattern}
                  applying={applying}
                  copied={copiedFlag}
                  onApply={runApply}
                  onNotice={setAppliedBanner}
                  onCopy={(text) => void handleCopyOutput(text)}
                  onApplyAsNewScriptVersion={onApplyAsNewScriptVersion}
                  onCreateNewScript={onCreateNewScript}
                  onSendArticleToStudio={onSendArticleToStudio}
                />
              </ArticleBoundary>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

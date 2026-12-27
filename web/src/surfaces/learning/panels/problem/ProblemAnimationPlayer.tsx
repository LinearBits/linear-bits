import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EyeIcon,
  EyeOffIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
} from 'lucide-react';
import { type Item } from '@/content';
import { problemContentIdForItem } from '@/content/catalog';
import { problemSourceLookupId } from '@/lib/run/problemSourceAvailability';
import { usePlayer } from '@/core/usePlayer';
import type { Frame, ProblemPlugin } from '@/core/types';
import { useWorkspacePlugin } from '@/hooks/useWorkspacePlugin';
import {
  buildFrameContextValue,
  CanvasStaticContext,
  useInputFrameCounts,
  type CanvasStatic,
} from '@/lib/canvas';
import { CanvasFrameProvider, CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import { usePracticeAllowed } from '@/surfaces/learning/learn/premium/practiceAccess';
import { useProblemCodeVariants } from '@/surfaces/learning/learn/problems/codeVariants';
import { ProSolutionLanguageGate } from '@/surfaces/learning/learn/premium/ProSolutionLanguageGate';
import { SolutionViewConsent } from './run-studio/ReferencePeek';
import { recordedSolutionVariants, useSolutionViewGate } from './run-studio/useSolutionViewGate';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { AnimationInputSelect } from '@/surfaces/learning/panels/visualize/AnimationInputSelect';
import { VizPanelBody } from '@/surfaces/learning/panels/visualize/VizPanelBody';
import { recordWorkspaceFrames } from '@/hooks/useWorkspaceRuntime';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGE_LABELS,
  PROGRAMMING_LANGUAGES,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { ensureReactFlowCssLoaded } from '@/styles/ensureWorkspaceCss';
import { AnimationCodePanel, pickReplayVariant, replayFileLabel } from './AnimationCodePanel';
import { AnimationTransport } from './AnimationTransport';
import { useDesignSceneFit } from './useDesignSceneFit';

const EMPTY_REPLAY_FRAMES: Frame<any>[] = [];

export function ProblemAnimationPlayer({
  item,
  animationId,
  approachId,
  preferredInput,
  referenceReplay,
  replayMethodLabel,
  referenceScoped,
  headSlot,
}: {
  item: Item;
  animationId: string;
  /** An alternate solution's replay: the problem's code approach it walks. */
  approachId?: string | undefined;
  preferredInput?: unknown;
  referenceReplay: boolean;
  replayMethodLabel: string;
  referenceScoped: boolean;
  /** The dialog header's middle slot: the title and replay controls render there
      so the pager, title and actions share one row. */
  headSlot: HTMLElement | null;
}) {
  const parentStatic = useContext(CanvasStaticContext);
  const sameParentItem = !parentStatic || parentStatic.item.id === item.id;
  const inheritedInputId = sameParentItem ? parentStatic?.inputId : undefined;
  const inheritedCustomInput = sameParentItem ? parentStatic?.customInput : undefined;
  const { plugin, pluginLoading, pluginError } = useWorkspacePlugin(animationId);
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  const hybridHidesTransport = useDesignHybridHidesTransport(plugin?.meta.designHybrid);

  // The dropdown's pick wins over whatever the host canvas is replaying; until
  // the learner picks, the replay opens on the host's input (or its own first).
  const [pickedInputId, setPickedInputId] = useState<string | null>(null);
  const inputId = useMemo(() => {
    if (!plugin) return pickedInputId ?? inheritedInputId ?? '';
    for (const wanted of [pickedInputId, inheritedInputId]) {
      if (wanted && plugin.inputs.some((entry) => entry.id === wanted)) return wanted;
    }
    return plugin.inputs[0]?.id ?? '';
  }, [plugin, pickedInputId, inheritedInputId]);
  const runsCustomInput =
    pickedInputId === null && (inheritedCustomInput != null || preferredInput !== undefined);

  const sampleValue = useMemo(() => {
    if (!plugin) return preferredInput ?? inheritedCustomInput ?? null;
    const sample = plugin.inputs.find((entry) => entry.id === inputId) ?? plugin.inputs[0];
    if (pickedInputId === null) {
      if (inheritedCustomInput != null) return inheritedCustomInput;
      if (preferredInput !== undefined) return preferredInput;
    }
    return sample?.value ?? null;
  }, [plugin, inputId, pickedInputId, preferredInput, inheritedCustomInput]);

  const [recorded, setRecorded] = useState<{
    plugin: ProblemPlugin<any, any>;
    input: unknown;
    frames: Frame<any>[];
    runtimeError: string | null;
  } | null>(null);
  useEffect(() => {
    // Switching input keeps the previous recording on screen until the new one
    // lands: blanking to "Loading" would unmount the dropdown mid-choice.
    // Recording is synchronous inside the timer, so clearing the timer is the
    // whole cancellation: a superseded recording never starts.
    if (!plugin) return;
    const timer = window.setTimeout(() => {
      setRecorded({ plugin, input: sampleValue, ...recordWorkspaceFrames(plugin, sampleValue) });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [plugin, sampleValue]);
  const recordingSettled =
    recorded != null && recorded.plugin === plugin && Object.is(recorded.input, sampleValue);
  const recordingShown = recorded != null && recorded.plugin === plugin;
  const frames = recordingShown ? recorded.frames : EMPTY_REPLAY_FRAMES;
  const runtimeError = recordingShown ? recorded.runtimeError : null;
  const player = usePlayer(Math.max(frames.length, 1), frames);
  const frame = frames[player.index] ?? frames[0];
  const inputFrameCounts = useInputFrameCounts(recordingSettled ? plugin : null, inputId);

  // Each replay reads the source of its own problem, so a secondary animation
  // never places the parent problem's algorithm beside different frames. An
  // alternate solution's replay reads its problem's rows and keeps only that
  // approach (see pickReplayVariant).
  const [preferredLanguage] = useProgrammingLanguage();
  // Follows the learner's language until they pick one here.
  const [pickedLanguage, setReplayLanguage] = useState<ProgrammingLanguage | null>(null);
  const replayLanguage = pickedLanguage ?? preferredLanguage;
  const practiceAllowed = usePracticeAllowed();
  const problemSource = referenceReplay || Boolean(approachId);
  const runnerProblemId = problemSource ? problemSourceLookupId(item) : animationId;
  const sourceProblemId = problemSource ? problemContentIdForItem(item) : animationId;
  const sourceCode = useMemo(
    () => ({
      ...(plugin?.code !== undefined ? { code: plugin.code } : {}),
      ...(plugin?.extraCode !== undefined ? { extraCode: plugin.extraCode } : {}),
    }),
    [plugin?.code, plugin?.extraCode],
  );
  const solutionView = useSolutionViewGate(null);
  const gateCode = false;
  const {
    variants: fallbackVariants,
    proSolutionLanguages: fallbackProLanguages,
    runnerSupportSettled = true,
  } = useProblemCodeVariants(
    sourceProblemId,
    sourceCode,
    runnerProblemId,
    problemSource ? item.id : animationId,
    !gateCode,
  );
  const variants = useMemo(() => {
    if (!gateCode) return fallbackVariants;
    return recordedSolutionVariants(solutionView.data, runnerProblemId, runnerSupportSettled);
  }, [fallbackVariants, gateCode, runnerProblemId, runnerSupportSettled, solutionView.data]);
  const proSolutionLanguages = gateCode
    ? (solutionView.data?.proSolutionLanguages ?? [])
    : fallbackProLanguages;
  const availableLanguages = useMemo(
    () =>
      PROGRAMMING_LANGUAGES.filter(
        (language) =>
          normalizeProgrammingLanguage(pickReplayVariant(variants, language, approachId)?.lang) ===
          language,
      ),
    [variants, approachId],
  );
  const activeLanguage = availableLanguages.includes(replayLanguage)
    ? replayLanguage
    : (availableLanguages[0] ?? DEFAULT_PROGRAMMING_LANGUAGE);
  const codeVariant = practiceAllowed
    ? pickReplayVariant(variants, activeLanguage, approachId)
    : null;
  const [codeMode, setCodeMode] = useState<'typealong' | 'walkthrough'>('typealong');
  const typeAlongTabId = useId();
  const walkthroughTabId = useId();
  const codePanelId = useId();
  useEffect(() => {
    if (player.isPlaying) setCodeMode('walkthrough');
  }, [player.isPlaying]);
  const [blurCode, setBlurCode] = useState(false);
  const [collapsed, setCollapsed] = useState<'code' | 'animation' | null>(null);
  const setCodeView = useCallback(
    (node: HTMLDivElement | null) => {
      if (node) node.inert = blurCode;
    },
    [blurCode],
  );
  const stageRef = useRef<HTMLDivElement>(null);
  // The stage only mounts once a recording is on screen and the board is
  // expanded; keyed on the plugin alone, the fit ran before it existed and
  // never again.
  useDesignSceneFit(
    stageRef,
    Boolean(plugin?.meta.designHybrid) && recordingShown && collapsed !== 'animation',
  );
  useEffect(() => {
    // Graph boards draw with React Flow; hosts outside the canvas (a memory-room
    // door) never loaded its stylesheet.
    void ensureReactFlowCssLoaded();
  }, []);

  const staticValue = useMemo((): CanvasStatic | null => {
    if (!plugin) return null;
    return {
      plugin,
      item,
      inputId,
      setInputId: (_id: string) => {},
      customInput: inheritedCustomInput ?? null,
      setCustomInput: (_value: unknown) => {},
      selectedPatternLessonId: null,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    };
  }, [plugin, item, inputId, inheritedCustomInput, inputFrameCounts, selectedNode]);

  const frameValue = useMemo(
    () => buildFrameContextValue(frames, player, frame),
    [frames, player, frame],
  );

  const caption = frame?.move.caption?.trim() ?? '';

  if (pluginLoading || (plugin && !recordingShown)) {
    return (
      <div className="problem-animation-dialog__status" aria-busy="true">
        Loading animation…
      </div>
    );
  }

  const error = pluginError ?? runtimeError;
  if (error || !plugin || !staticValue) {
    return (
      <div className="problem-animation-dialog__status" data-tone="error" role="alert">
        {error || 'Animation unavailable.'}
      </div>
    );
  }

  const hidesTransport = Boolean(plugin.meta.static) || hybridHidesTransport;
  const subject = runsCustomInput
    ? 'Custom input'
    : (plugin.inputs.find((entry) => entry.id === inputId)?.label ?? '');
  // A design scene draws one fixed architecture whatever the input.
  const inputPicker = !plugin.meta.designHybrid && (plugin.inputs.length > 1 || runsCustomInput);
  // An alternate's Big-O is the method's own, which its code row carries.
  const cost = (approachId && codeVariant?.methodTimeComplexity) || plugin.meta.timeComplexity;
  const showCodeColumn =
    Boolean(codeVariant) ||
    proSolutionLanguages.length > 0 ||
    (gateCode && solutionView.needsConsent);
  const codeCollapsed = collapsed === 'code';
  const animationCollapsed = collapsed === 'animation';

  return (
    <CanvasStaticProvider value={staticValue}>
      <CanvasFrameProvider value={frameValue}>
        <div
          className="anim-replay"
          data-code={showCodeColumn ? '' : undefined}
          data-focus={codeCollapsed ? 'animation' : animationCollapsed ? 'code' : undefined}
          data-blur={blurCode ? '' : undefined}
        >
          {headSlot
            ? createPortal(
                <>
                  <h3 className="anim-replay__title">
                    {plugin.meta.title}
                    {subject && !inputPicker ? (
                      <span className="anim-replay__subject"> · {subject}</span>
                    ) : null}
                  </h3>
                  {inputPicker ? (
                    <AnimationInputSelect
                      className="anim-replay__input"
                      inputs={plugin.inputs}
                      value={inputId}
                      custom={runsCustomInput}
                      onChange={setPickedInputId}
                    />
                  ) : null}
                  {cost ? (
                    <span
                      className="anim-replay__cost"
                      title={referenceScoped ? `Reference method: ${cost}` : cost}
                    >
                      {referenceScoped ? `Ref ${cost}` : cost}
                    </span>
                  ) : null}
                  {showCodeColumn ? (
                    <div className="anim-replay__focus" role="group" aria-label="Focus">
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={blurCode}
                        aria-label={blurCode ? 'Unblur code' : 'Blur code'}
                        title={blurCode ? 'Unblur code' : 'Blur code'}
                        onClick={() => setBlurCode((on) => !on)}
                      >
                        {blurCode ? <EyeIcon aria-hidden /> : <EyeOffIcon aria-hidden />}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={codeCollapsed}
                        aria-label={codeCollapsed ? 'Expand code' : 'Collapse code'}
                        title={codeCollapsed ? 'Expand code' : 'Collapse code'}
                        onClick={() =>
                          setCollapsed((current) => (current === 'code' ? null : 'code'))
                        }
                      >
                        {codeCollapsed ? (
                          <PanelRightOpenIcon aria-hidden />
                        ) : (
                          <PanelRightCloseIcon aria-hidden />
                        )}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={animationCollapsed}
                        aria-label={animationCollapsed ? 'Expand animation' : 'Collapse animation'}
                        title={animationCollapsed ? 'Expand animation' : 'Collapse animation'}
                        onClick={() =>
                          setCollapsed((current) => (current === 'animation' ? null : 'animation'))
                        }
                      >
                        {animationCollapsed ? (
                          <PanelLeftOpenIcon aria-hidden />
                        ) : (
                          <PanelLeftCloseIcon aria-hidden />
                        )}
                      </button>
                    </div>
                  ) : null}
                </>,
                headSlot,
              )
            : null}
          {animationCollapsed ? null : (
            <section className="anim-replay__board" aria-busy={recordingSettled ? undefined : true}>
              <div ref={stageRef} className="problem-animation-dialog__stage">
                {/* stretchStage stretches the board to the panel so a rail reaches
                  the bottom edge; the replay hides the rail, so stretching would
                  only pin a short board to the top of its slot. */}
                <VizPanelBody
                  showTransport={false}
                  stretchStage={false}
                  maxFitUpscale={2.5}
                  fitPad={6}
                  showDeltaStrip={false}
                  compactView={Boolean(codeVariant)}
                />
              </div>
              {!hidesTransport ? (
                // The step's own sentence. Many boards keep their running state
                // (the path so far, the sum, the map) in the studio's side rail,
                // which this card has no width for — without the sentence those
                // replays were a highlight moving over bare cells. A fixed
                // three-line slot keeps the board from resizing between steps.
                // Announced only while the learner is driving: a polite region
                // firing once a second through autoplay is noise, not help.
                <p
                  className="anim-replay__caption"
                  aria-live={player.isPlaying ? 'off' : 'polite'}
                  title={caption.length > 180 ? caption : undefined}
                >
                  {caption}
                </p>
              ) : caption ? (
                <p
                  className="problem-animation-dialog__sr-title"
                  aria-live={player.isPlaying ? 'off' : 'polite'}
                >
                  {caption}
                </p>
              ) : null}
              {!hidesTransport ? <AnimationTransport player={player} noun="replay" /> : null}
            </section>
          )}
          {showCodeColumn && !codeCollapsed ? (
            <aside className="anim-replay__code">
              {gateCode && solutionView.needsConsent ? (
                <SolutionViewConsent
                  gate={solutionView}
                  title="Reference solution"
                  onClose={() => setCollapsed('code')}
                />
              ) : (
                <>
                  <div
                    className="anim-replay__language-bar"
                    role="group"
                    aria-label="Animation code language"
                  >
                    {availableLanguages.map((language) => (
                      <button
                        tabIndex={0}
                        key={language}
                        type="button"
                        aria-pressed={activeLanguage === language}
                        onClick={() => setReplayLanguage(language)}
                      >
                        {PROGRAMMING_LANGUAGE_LABELS[language]}
                      </button>
                    ))}
                    {proSolutionLanguages.length > 0 ? (
                      <ProSolutionLanguageGate languages={proSolutionLanguages} />
                    ) : null}
                  </div>
                  {codeVariant ? (
                    <>
                      <div
                        className="anim-replay__code-tabs"
                        role="tablist"
                        aria-label="Code view"
                        onKeyDown={(event) => {
                          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                            return;
                          event.preventDefault();
                          const current = codeMode === 'typealong' ? 0 : 1;
                          const next =
                            event.key === 'Home'
                              ? 0
                              : event.key === 'End'
                                ? 1
                                : (current + (event.key === 'ArrowLeft' ? -1 : 1) + 2) % 2;
                          setCodeMode(next === 0 ? 'typealong' : 'walkthrough');
                          const viewTabs =
                            event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                          viewTabs[next]?.focus();
                        }}
                      >
                        <button
                          id={typeAlongTabId}
                          type="button"
                          role="tab"
                          aria-selected={codeMode === 'typealong'}
                          aria-controls={codePanelId}
                          tabIndex={codeMode === 'typealong' ? 0 : -1}
                          onClick={() => setCodeMode('typealong')}
                        >
                          Type-along
                        </button>
                        <button
                          id={walkthroughTabId}
                          type="button"
                          role="tab"
                          aria-selected={codeMode === 'walkthrough'}
                          aria-controls={codePanelId}
                          tabIndex={codeMode === 'walkthrough' ? 0 : -1}
                          onClick={() => setCodeMode('walkthrough')}
                        >
                          Walk Through
                        </button>
                      </div>
                      <div
                        id={codePanelId}
                        role="tabpanel"
                        aria-labelledby={
                          codeMode === 'typealong' ? typeAlongTabId : walkthroughTabId
                        }
                        className="anim-replay__code-view"
                        ref={setCodeView}
                      >
                        {codeMode === 'typealong' ? (
                          <TypeAlongSnippet
                            code={codeVariant.text}
                            lang={codeVariant.lang ?? activeLanguage}
                            itemId={`replay-${animationId}`}
                            curriculumItemId={item.id}
                            fill
                            showSummary={false}
                            enlargeable={false}
                            runLauncher={false}
                            dock={
                              <div className="anim-replay__typealong-dock">
                                <span>
                                  {referenceReplay
                                    ? 'Reference method'
                                    : `${replayMethodLabel} method`}
                                </span>
                                <span>{replayFileLabel(codeVariant)}</span>
                              </div>
                            }
                          />
                        ) : (
                          <AnimationCodePanel
                            animationId={animationId}
                            variant={codeVariant}
                            move={frame?.move}
                            atStart={player.index === 0}
                            {...(referenceReplay
                              ? {}
                              : { methodLabel: `${replayMethodLabel} method` })}
                          />
                        )}
                      </div>
                    </>
                  ) : null}
                </>
              )}
            </aside>
          ) : null}
        </div>
      </CanvasFrameProvider>
    </CanvasStaticProvider>
  );
}

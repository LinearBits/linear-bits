import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BoxIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CornerUpRightIcon,
  GitBranchIcon,
  OrbitIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { buildCodeShapeModel, type CodeShapeKind } from './codeShapeModel';
import { ShapeStage } from './CodeShapeStage';
import { CodeShapeTrigger } from './CodeShapeTrigger';
import './CodeShapeExperiment.css';

const KIND_META: Record<CodeShapeKind, { label: string; detail: string }> = {
  loop: { label: 'Orbit', detail: 'repeats inward' },
  condition: { label: 'Gate', detail: 'chooses a path' },
  return: { label: 'Exit', detail: 'leaves the shape' },
};

const EMPTY_SHAPE_MODEL = {
  nodes: [],
  lineCount: 0,
  maxDepth: 0,
  counts: { loop: 0, condition: 0, return: 0 },
} as const;

export function CodeShapeExperiment({
  code,
  language,
  initialOpen = false,
}: {
  code: string;
  language: string;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const markerId = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  const model = useMemo(
    () => (open ? buildCodeShapeModel(code, language) : EMPTY_SHAPE_MODEL),
    [code, language, open],
  );
  const activeNode = model.nodes[activeIndex] ?? null;
  const close = () => {
    setPlaying(false);
    setOpen(false);
  };

  useFocusTrap(open, dialogRef, {
    onEscape: close,
    initialFocusSelector: '[data-code-shape-close]',
  });
  useBodyScrollLock(open);

  useEffect(() => {
    if (!playing || reducedMotion || !open || model.nodes.length === 0) return;
    const timeout = window.setTimeout(() => {
      if (activeIndex >= model.nodes.length - 1) {
        setPlaying(false);
      } else {
        setActiveIndex((index) => index + 1);
      }
    }, 920);
    return () => window.clearTimeout(timeout);
  }, [activeIndex, model.nodes.length, open, playing, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  useEffect(() => {
    if (activeIndex < model.nodes.length) return;
    setActiveIndex(Math.max(0, model.nodes.length - 1));
  }, [activeIndex, model.nodes.length]);

  const selectPrevious = () => {
    setPlaying(false);
    setActiveIndex((index) => (index <= 0 ? Math.max(0, model.nodes.length - 1) : index - 1));
  };

  const selectNext = () => {
    setPlaying(false);
    setActiveIndex((index) => (index + 1) % Math.max(1, model.nodes.length));
  };

  const toggleWalk = () => {
    if (reducedMotion) {
      selectNext();
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    if (activeIndex >= model.nodes.length - 1) setActiveIndex(0);
    setPlaying(true);
  };

  const dialog =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="code-shape-backdrop nodrag nopan nowheel"
            data-code-shape-overlay="true"
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <div
              ref={dialogRef}
              className="code-shape-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              data-playing={playing ? 'true' : 'false'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  close();
                  return;
                }
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
            >
              <header className="code-shape-dialog__header">
                <div className="code-shape-dialog__mark" aria-hidden>
                  <BoxIcon />
                </div>
                <div className="code-shape-dialog__heading">
                  <span>
                    <SparklesIcon aria-hidden />
                    Structure lens · spatial experiment
                  </span>
                  <h2 id={titleId}>Step inside your code</h2>
                  <p id={descriptionId} className="sr-only">
                    Deeper wells mean nested loops. Portals split branches. Returns rise back out.
                  </p>
                  <p aria-hidden="true">
                    Loops descend by scope. Gates split the plane. Returns rise back out.
                  </p>
                </div>
                <div className="code-shape-dialog__header-actions">
                  <span className="code-shape-dimension">3D</span>
                  <span className="code-shape-language">{language.toUpperCase()}</span>
                  <button
                    tabIndex={0}
                    type="button"
                    className="code-shape-icon-button"
                    aria-label="Close code shape"
                    data-code-shape-close
                    onClick={close}
                  >
                    <XIcon aria-hidden />
                  </button>
                </div>
              </header>

              <div className="code-shape-dialog__body">
                <section className="code-shape-stage" aria-label="Code shape canvas">
                  <div className="code-shape-stage__topline">
                    <div>
                      <span>3D depth map</span>
                      <strong>
                        {model.counts.loop === 0
                          ? 'A straight path'
                          : model.maxDepth > 1
                            ? `${model.maxDepth} nested levels`
                            : model.counts.loop > 1
                              ? `${model.counts.loop} loop paths`
                              : 'One inward loop'}
                      </strong>
                    </div>
                    <div className="code-shape-trace-controls">
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-icon-button"
                        aria-label="Previous landmark"
                        disabled={model.nodes.length === 0}
                        onClick={selectPrevious}
                      >
                        <ChevronLeftIcon aria-hidden />
                      </button>
                      <output
                        className="code-shape-progress"
                        aria-label={`Landmark ${model.nodes.length === 0 ? 0 : activeIndex + 1} of ${model.nodes.length}`}
                      >
                        {model.nodes.length === 0 ? 0 : activeIndex + 1} / {model.nodes.length}
                      </output>
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-icon-button"
                        aria-label="Next landmark"
                        disabled={model.nodes.length === 0}
                        onClick={selectNext}
                      >
                        <ChevronRightIcon aria-hidden />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-play"
                        disabled={model.nodes.length === 0}
                        onClick={toggleWalk}
                      >
                        {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
                        {reducedMotion
                          ? 'Step structure'
                          : playing
                            ? 'Pause walk'
                            : 'Walk structure'}
                      </button>
                    </div>
                  </div>
                  <div className="code-shape-stage__canvas">
                    <div className="code-shape-stage__scene">
                      <ShapeStage nodes={model.nodes} activeNode={activeNode} markerId={markerId} />
                    </div>
                    {activeNode ? (
                      <div
                        className="code-shape-stage__caption"
                        aria-live={playing ? 'off' : 'polite'}
                      >
                        <span>
                          {KIND_META[activeNode.kind].label} · line {activeNode.line} · depth{' '}
                          {activeNode.depth}
                        </span>
                        <code>{activeNode.source}</code>
                      </div>
                    ) : null}
                  </div>
                  <div className="code-shape-legend" aria-label="Shape legend">
                    <span>
                      <OrbitIcon aria-hidden /> Orbit <small>loop</small>
                    </span>
                    <span>
                      <GitBranchIcon aria-hidden /> Gate <small>condition</small>
                    </span>
                    <span>
                      <CornerUpRightIcon aria-hidden /> Exit <small>return</small>
                    </span>
                  </div>
                </section>

                <aside className="code-shape-inspector" aria-label="Detected code shapes">
                  <div className="code-shape-inspector__summary">
                    <span>Scene layers</span>
                    <strong>{model.nodes.length} landmarks</strong>
                    <p>{model.lineCount} source lines translated into control-flow geometry.</p>
                  </div>
                  <div className="code-shape-stats">
                    {(['loop', 'condition', 'return'] as const).map((kind) => (
                      <div key={kind}>
                        <strong>{model.counts[kind]}</strong>
                        <span>
                          {KIND_META[kind].label}
                          {model.counts[kind] === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <ol className="code-shape-steps">
                    {model.nodes.map((node, index) => (
                      <li key={node.id}>
                        <button
                          tabIndex={0}
                          type="button"
                          className={cn(
                            'code-shape-step',
                            index === activeIndex && 'code-shape-step--active',
                          )}
                          data-kind={node.kind}
                          aria-current={index === activeIndex ? 'step' : undefined}
                          onClick={() => {
                            setPlaying(false);
                            setActiveIndex(index);
                          }}
                        >
                          <span
                            className={`code-shape-step__glyph code-shape-step__glyph--${node.kind}`}
                          >
                            {node.kind === 'loop' ? (
                              <OrbitIcon aria-hidden />
                            ) : node.kind === 'condition' ? (
                              <GitBranchIcon aria-hidden />
                            ) : (
                              <CornerUpRightIcon aria-hidden />
                            )}
                          </span>
                          <span className="code-shape-step__copy">
                            <strong>
                              {KIND_META[node.kind].label}
                              <small>L{node.line}</small>
                            </strong>
                            <code>{node.source}</code>
                            <span className="sr-only">
                              Depth {node.depth}
                              {node.parentLoopId ? ', nested inside a loop' : ', outer scope'}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                    {model.nodes.length === 0 ? (
                      <li>
                        <p className="code-shape-steps__empty">
                          This code has no loop, condition, or return yet. Add one and reopen the
                          lens.
                        </p>
                      </li>
                    ) : null}
                  </ol>
                  <footer className="code-shape-inspector__footer">
                    <span>How to read it</span>
                    <p>Move inward and down. Gates split the plane; exits rise back out.</p>
                  </footer>
                </aside>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <CodeShapeTrigger
        expanded={open}
        onOpen={() => {
          setActiveIndex(0);
          setOpen(true);
        }}
      />
      {dialog}
    </>
  );
}

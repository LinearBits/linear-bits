import { useMemo, useRef, useState } from 'react';
import {
  BookOpenIcon,
  CheckIcon,
  CpuIcon,
  LayersIcon,
  RotateCcwIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';
import { ArticleBoundary } from './ArticleBoundary';
import { articleHref } from './shared';
import { countOf } from './format';
import { SimulatorParamControls } from './SimulatorParamControls';
import { SimulatorEngine } from './simulators/SimulatorEngine';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { defaultSimulatorParams, getSimulatorSpec, SIMULATOR_STACK } from './simulatorStack';

export interface SimulatorUnitViewProps {
  readonly simulatorId: string;
  readonly customTitle?: string | undefined;
  readonly caption?: string | undefined;
  /** Controlled parameter overrides (used by Ideas Board canvas cards to persist state in Yjs meta). */
  readonly values?: Readonly<Record<string, number>> | undefined;
  readonly onChangeValue?: ((key: string, value: number) => void) | undefined;
  /** Allows switching which simulator from the stack is loaded in this unit (Editor & Canvas). */
  readonly onSelectSimulator?: ((nextSimulatorId: string) => void) | undefined;
  /** Rendering surface: 'reader' | 'editor' | 'canvas'. */
  readonly surface?: 'reader' | 'editor' | 'canvas' | undefined;
  readonly compact?: boolean | undefined;
}

const CATEGORIES = [
  'All',
  'ML Mathematics',
  'Memory Science',
  'Spatial Learning',
  'Practice & Method',
  'AI History & Neural Nets',
  'Algorithmic Invariants',
] as const;

export function SimulatorStackPicker({
  activeSimulatorId,
  onSelect,
  onClose,
}: {
  activeSimulatorId?: string | undefined;
  onSelect?: ((simulatorId: string) => void) | undefined;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [previewId, setPreviewId] = useState<string | null>(activeSimulatorId ?? null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useFocusTrap(true, panelRef, { onEscape: onClose, initialFocusSelector: 'input[type="search"]' });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SIMULATOR_STACK.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.formula.toLowerCase().includes(q) ||
        item.articleTitle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div
      className="as-sim-stack"
      role="dialog"
      aria-modal="true"
      aria-label="Simulator Stack Browser"
    >
      <div className="as-sim-stack__backdrop" onClick={onClose} aria-hidden="true" />
      <div className="as-sim-stack__panel" ref={panelRef}>
        <header className="as-sim-stack__head">
          <div>
            <span className="article-studio__eyebrow">
              <LayersIcon size={13} aria-hidden="true" /> Topic Simulator Stack ·{' '}
              {countOf(SIMULATOR_STACK.length, 'Unit')}
            </span>
            <h3>Browse & Choose an Interactive Simulator</h3>
            <p>
              Every simulator works as a portable block inside the Article Editor, Reader, and Ideas
              Board Canvas.
            </p>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="as-sim-stack__close"
            onClick={onClose}
            aria-label="Close simulator stack"
          >
            <XIcon size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="as-sim-stack__controls">
          <label className="as-sim-stack__search">
            <SearchIcon size={15} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              aria-label="Search simulators"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic, formula, or article (e.g. Mahalanobis, Isolation Forest, Attention)…"
            />
          </label>
          <div
            className="as-sim-stack__pills"
            role="group"
            aria-label="Filter simulators by category"
          >
            {CATEGORIES.map((cat) => (
              <button
                tabIndex={0}
                key={cat}
                type="button"
                aria-pressed={category === cat}
                className="as-sim-stack__pill"
                data-active={category === cat}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {!onSelect && previewId ? (
          <div className="as-sim-stack__preview">
            <ArticleBoundary what="the simulator preview" resetKeys={[previewId]}>
              <SimulatorUnitView
                simulatorId={previewId}
                surface="reader"
                onSelectSimulator={(nextId) => setPreviewId(nextId)}
              />
            </ArticleBoundary>
          </div>
        ) : null}

        <div className="as-sim-stack__grid">
          {filtered.length === 0 ? (
            <div className="as-sim-stack__empty" role="status">
              <p>
                {query.trim()
                  ? `No matches for “${query.trim()}”`
                  : 'No simulator matches this category.'}
              </p>
              <button
                tabIndex={0}
                type="button"
                className="as-sim-stack__choose"
                onClick={() => {
                  setQuery('');
                  setCategory('All');
                  searchRef.current?.focus();
                }}
              >
                Show every simulator
              </button>
            </div>
          ) : null}
          {filtered.map((item) => {
            const selected = onSelect ? item.id === activeSimulatorId : item.id === previewId;
            return (
              <div key={item.id} className="as-sim-stack__card" data-selected={selected}>
                <div className="as-sim-stack__card-top">
                  <span className="as-sim-stack__cat">{item.category}</span>
                  <code className="as-sim-stack__formula">{item.formula}</code>
                </div>
                <h4>{item.title}</h4>
                <p>{item.subtitle}</p>
                <div className="as-sim-stack__meta">
                  <a href={articleHref(item.articleSlug)}>
                    <BookOpenIcon size={12} aria-hidden="true" /> {item.articleTitle}
                  </a>
                </div>
                <div className="as-sim-stack__actions">
                  <button
                    tabIndex={0}
                    type="button"
                    className="as-sim-stack__choose"
                    aria-label={`Select ${item.title}`}
                    onClick={() => {
                      if (onSelect) {
                        onSelect(item.id);
                        onClose();
                      } else {
                        setPreviewId(item.id);
                      }
                    }}
                  >
                    {selected ? (
                      <CheckIcon size={14} aria-hidden="true" />
                    ) : (
                      <SparklesIcon size={14} aria-hidden="true" />
                    )}
                    <span>
                      {onSelect
                        ? selected
                          ? 'Selected'
                          : 'Use Simulator'
                        : selected
                          ? 'Previewing'
                          : 'Preview Live'}
                    </span>
                  </button>
                  <AddToBoardButton
                    entity={{ kind: 'simulator', id: item.id, title: item.title }}
                    label="Add to Canvas"
                    compact
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SimulatorUnitView({
  simulatorId,
  customTitle,
  caption,
  values: controlledValues,
  onChangeValue,
  onSelectSimulator,
  surface = 'reader',
  compact = false,
}: SimulatorUnitViewProps) {
  const [overrideId, setOverrideId] = useState<string | null>(null);
  const effectiveId = onSelectSimulator ? simulatorId : (overrideId ?? simulatorId);
  const spec = useMemo(() => getSimulatorSpec(effectiveId), [effectiveId]);
  const [localValues, setLocalValues] = useState<Record<string, number>>(() =>
    defaultSimulatorParams(spec),
  );
  const [stackOpen, setStackOpen] = useState(false);

  const activeValues = useMemo(() => {
    const defaults = defaultSimulatorParams(spec);
    if (controlledValues) return { ...defaults, ...controlledValues };
    return { ...defaults, ...localValues };
  }, [spec, controlledValues, localValues]);

  const setParam = (key: string, nextVal: number) => {
    if (onChangeValue) onChangeValue(key, nextVal);
    else setLocalValues((prev) => ({ ...prev, [key]: nextVal }));
  };

  const applyPreset = (presetValues: Readonly<Record<string, number>>) => {
    for (const [k, v] of Object.entries(presetValues)) {
      setParam(k, v);
    }
  };

  const resetDefaults = () => {
    const defaults = defaultSimulatorParams(spec);
    for (const [k, v] of Object.entries(defaults)) {
      setParam(k, v);
    }
  };

  return (
    <section
      className="as-sim"
      data-surface={surface}
      data-compact={compact ? 'true' : undefined}
      data-simulator-id={spec.id}
      aria-label={customTitle || spec.title}
    >
      <header className="as-sim__head">
        <div className="as-sim__title-wrap">
          <div className="as-sim__badges">
            <span className="as-sim__badge">
              <CpuIcon size={12} aria-hidden="true" /> Interactive Simulator
            </span>
            <span className="as-sim__cat">{spec.category}</span>
            <code className="as-sim__formula-pill">{spec.formula}</code>
          </div>
          <h3 className="as-sim__title">{customTitle || spec.title}</h3>
          {!compact ? <p className="as-sim__subtitle">{caption || spec.subtitle}</p> : null}
        </div>

        <div className="as-sim__toolbar" data-print="hide">
          <button
            tabIndex={0}
            type="button"
            className="as-sim__btn"
            onClick={() => setStackOpen(true)}
            title={`Browse all ${countOf(SIMULATOR_STACK.length, 'topic simulator')} in the Simulator Stack`}
          >
            <LayersIcon size={14} aria-hidden="true" />
            <span>Stack ({SIMULATOR_STACK.length})</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="as-sim__btn"
            onClick={resetDefaults}
            title="Reset parameters to default"
          >
            <RotateCcwIcon size={14} aria-hidden="true" />
            <span className="sr-only">Reset</span>
          </button>
          {surface !== 'canvas' ? (
            <AddToBoardButton
              entity={{ kind: 'simulator', id: spec.id, title: spec.title }}
              label="Add to Canvas"
            />
          ) : (
            <a className="as-sim__btn" href={articleHref(spec.articleSlug)}>
              <BookOpenIcon size={14} aria-hidden="true" />
              <span>Article</span>
            </a>
          )}
        </div>
      </header>

      <SimulatorParamControls
        spec={spec}
        values={activeValues}
        compact={compact}
        onChange={setParam}
        onApplyPreset={applyPreset}
      />

      <ArticleBoundary what="this simulation" resetKeys={[spec.id, activeValues]}>
        <SimulatorEngine spec={spec} values={activeValues} />
      </ArticleBoundary>

      <footer className="as-sim__foot">
        <span className="as-sim__rule">
          <strong>Rule:</strong> <code>{spec.decisionRule}</code>
        </span>
        <span className="as-sim__takeaway">{spec.takeaway}</span>
      </footer>

      {stackOpen ? (
        <SimulatorStackPicker
          activeSimulatorId={spec.id}
          onSelect={(nextId) => {
            if (onSelectSimulator) {
              onSelectSimulator(nextId);
            } else {
              setOverrideId(nextId);
              const nextSpec = getSimulatorSpec(nextId);
              setLocalValues(defaultSimulatorParams(nextSpec));
            }
          }}
          onClose={() => setStackOpen(false)}
        />
      ) : null}
    </section>
  );
}

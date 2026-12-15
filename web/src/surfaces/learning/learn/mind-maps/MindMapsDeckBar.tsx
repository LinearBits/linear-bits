import type { ComponentType } from 'react';
import { ArrowDown, Eye, EyeOff } from 'lucide-react';
import { AppHeaderPageBar, useAppHeaderPageBarInHeader } from '@/shell/AppHeaderContext';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { MIND_MAP_ATLAS_GROUPS, mindMapAtlasTab, type MindMapAtlasTabId } from './mindMapAtlasData';

export interface MindMapsDeckBarProps {
  readonly icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  readonly groupLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly tone: string;
  readonly tabId: MindMapAtlasTabId;
  readonly slide: number;
  readonly slideCount: number;
  readonly recallMode: boolean;
  readonly onGoTo: (id: MindMapAtlasTabId) => void;
  readonly onToggleRecall: () => void;
  readonly onScrollToMap: () => void;
}

/**
 * The deck's place, jump list, recall switch and progress. Inside the app
 * header they ride in its page bar under the map's title; without a header
 * they keep the deck's own masthead.
 */
export function MindMapsDeckBar({
  icon: Icon,
  groupLabel,
  title,
  summary,
  tone,
  tabId,
  slide,
  slideCount,
  recallMode,
  onGoTo,
  onToggleRecall,
  onScrollToMap,
}: MindMapsDeckBarProps) {
  const inHeader = useAppHeaderPageBarInHeader();
  const progress = ((slide + 1) / slideCount) * 100;
  const Bar = inHeader ? 'div' : 'header';

  const bar = (
    <Bar
      className="mind-map-deck__bar"
      data-placement={inHeader ? 'header' : undefined}
      data-atlas-tone={inHeader ? tone : undefined}
    >
      <span className="mind-map-deck__badge" aria-hidden="true">
        <Icon size={15} strokeWidth={2.1} />
      </span>

      <div className="mind-map-deck__identity" {...tourAnchor(TOUR_ANCHORS.mindMapsIdentity)}>
        <small>
          <span>Mind maps</span>
          <span aria-hidden="true">·</span>
          <span>{groupLabel}</span>
          <span aria-hidden="true">·</span>
          <span>
            Map {String(slide + 1).padStart(2, '0')} of {slideCount}
          </span>
        </small>
        {inHeader && (
          <span className="mind-map-deck__position" aria-hidden="true">
            {slide + 1}/{slideCount}
          </span>
        )}
        {inHeader ? null : <h1>{title}</h1>}
      </div>

      <p className="mind-map-deck__summary">{summary}</p>

      <div className="mind-map-deck__tools">
        <label className="mind-map-deck__jump" {...tourAnchor(TOUR_ANCHORS.mindMapsJump)}>
          <span className="sr-only">Jump to a mind map</span>
          <select
            value={tabId}
            onChange={(event) => onGoTo(event.target.value as MindMapAtlasTabId)}
          >
            {MIND_MAP_ATLAS_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.tabIds.map((id) => (
                  <option key={id} value={id}>
                    {mindMapAtlasTab(id).title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="mind-map-deck__recall"
          data-active={recallMode || undefined}
          {...tourAnchor(TOUR_ANCHORS.mindMapsRecall)}
          aria-label={recallMode ? 'Recall on' : 'Recall mode'}
          aria-pressed={recallMode}
          onClick={onToggleRecall}
        >
          {recallMode ? (
            <EyeOff size={15} aria-hidden="true" />
          ) : (
            <Eye size={15} aria-hidden="true" />
          )}
          <span>{recallMode ? 'Recall on' : 'Recall mode'}</span>
        </button>

        <button
          type="button"
          className="mind-map-deck__scroll"
          aria-label="Scroll to map"
          onClick={onScrollToMap}
        >
          <ArrowDown size={15} aria-hidden="true" />
          <span>Scroll to map</span>
        </button>
      </div>

      <div
        className="mind-map-deck__progress"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={slideCount}
        aria-valuenow={slide + 1}
        aria-label="Deck progress"
      >
        <span style={{ width: `${progress}%` }} />
      </div>
    </Bar>
  );

  if (!inHeader) return bar;
  return (
    <>
      <h1 className="sr-only">{title}</h1>
      <AppHeaderPageBar className="mind-map-chrome">{bar}</AppHeaderPageBar>
    </>
  );
}

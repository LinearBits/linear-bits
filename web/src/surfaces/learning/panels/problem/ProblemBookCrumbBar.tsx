import type { ReactNode } from 'react';
import type { Item } from '@/content/types';
import { BookAppearancePopover } from '@/surfaces/learning/book';
import { ProblemScratchButton } from '@/shell/ProblemScratchButton';
import { StudioItemCrumb } from '@/surfaces/learning/learn/studio/StudioItemCrumb';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { BriefGuidedToggle } from './BriefGuidedToggle';
import { ProblemCanvasMenu } from './ProblemCanvasMenu';

/**
 * Catalog trail on the desk, with the workspaces (Scratch, the Canvas split
 * menu) and the reading tools (Guide, appearance) pinned to the right, and an
 * optional centered slot (e.g. the catalog pager) between them.
 */
export function ProblemBookCrumbBar({
  itemId,
  item,
  center,
}: {
  itemId: string;
  item?: Item;
  center?: ReactNode;
}) {
  return (
    <div className="overview-book-crumb-bar nodrag nowheel nopan">
      <StudioItemCrumb itemId={itemId} className="overview-book-crumb" />
      {center != null ? (
        <div className="overview-book-crumb-bar__center nodrag nowheel nopan">{center}</div>
      ) : null}
      <div
        className="overview-book-crumb-bar__tools nodrag nowheel nopan"
        {...tourAnchor(TOUR_ANCHORS.problemDesk)}
      >
        <div className="overview-book-crumb-bar__workspaces">
          <ProblemScratchButton
            itemId={itemId}
            {...(item?.title ? { itemTitle: item.title } : {})}
            variant="crumb"
            className="nodrag shrink-0"
          />
          <ProblemCanvasMenu
            itemId={itemId}
            {...(item?.title ? { itemTitle: item.title } : {})}
            className="overview-book-crumb-bar__canvas"
          />
        </div>
        <BriefGuidedToggle
          itemId={itemId}
          {...(item ? { item } : {})}
          className="overview-book-crumb-bar__guide shrink-0"
        />
        <BookAppearancePopover className="overview-book-crumb-bar__appearance shrink-0" />
      </div>
    </div>
  );
}

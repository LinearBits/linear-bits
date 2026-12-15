import type { SyntheticEvent } from 'react';
import { cn } from '@/lib/utils/cn';
import { faceBackgroundStyle, type BookFlipFaces } from './bookSpreadSnapshot';
import type { BookTurnDirection } from '@/store/study/bookTurnStore';

/**
 * A two-faced paper leaf hinged at the centre gutter. Faces may carry
 * content-aware spread snapshots; content underneath stays mounted.
 */
export function BookPageFlip({
  direction,
  faces,
  onDone,
}: {
  direction: BookTurnDirection;
  faces: BookFlipFaces;
  onDone: () => void;
}) {
  const frontStyle = faceBackgroundStyle(faces.frontSrc, faces.front);
  const backStyle = faceBackgroundStyle(faces.backSrc, faces.back);
  const handleLeafEnd = (event: SyntheticEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    onDone();
  };

  return (
    <div
      className={cn('overview-book-flip', `overview-book-flip--${direction}`)}
      aria-hidden="true"
      data-content-aware={faces.frontSrc || faces.backSrc ? 'true' : 'false'}
    >
      <div className="overview-book-flip__shadow" />
      <div className="overview-book-flip__leaf" onAnimationEnd={handleLeafEnd}>
        <span
          className={cn(
            'overview-book-flip__face overview-book-flip__face--front',
            faces.frontSrc && 'overview-book-flip__face--snap',
          )}
          style={frontStyle}
          data-face-half={faces.front}
        />
        <span
          className={cn(
            'overview-book-flip__face overview-book-flip__face--back',
            faces.backSrc && 'overview-book-flip__face--snap',
          )}
          style={backStyle}
          data-face-half={faces.back}
        />
      </div>
    </div>
  );
}

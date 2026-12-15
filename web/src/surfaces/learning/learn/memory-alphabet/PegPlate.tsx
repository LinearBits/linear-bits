import { memo } from 'react';
import { ContentMark } from '@/components/shared/ContentMark';
import { cn } from '@/lib/utils/cn';
import { pegGlyphMode, pegGlyphScene } from './pegGlyphs';
import { PegScene } from './PegScene';
import { memoryAlphabetSceneAsset } from './memoryAlphabetSceneAssets.generated';
import type { SceneMoment } from './pegSceneStories';
import type { PegOption } from './pegs';
import './memory-alphabet-art.css';

function PegSymbol({ value, centered = false }: { value: string; centered?: boolean }) {
  return (
    <svg
      className="peg-plate__mark"
      data-centered={centered ? '' : undefined}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      focusable="false"
      aria-hidden
    >
      <text x={centered ? 50 : 94} y={centered ? 69 : 92} textAnchor={centered ? 'middle' : 'end'}>
        {value}
      </text>
    </svg>
  );
}

// Memoized: a built-in option is one object for the page's life, and the hosts
// that repaint on every keystroke (a story's scene, the speller, the alphabet
// search) would otherwise rebuild each unchanged plate's scene every time.
export const PegPlate = memo(function PegPlate({
  option,
  size = 'lg',
  watermark,
  className,
  isolated = false,
  sceneMoment = 'reveal',
  eager = false,
  fit = 'contain',
}: {
  option: PegOption;
  size?: 'lg' | 'sm';
  /** The digit or letter, ghosted behind the picture. Large plates only. */
  watermark?: string;
  className?: string;
  isolated?: boolean;
  sceneMoment?: SceneMoment;
  /** Load the picture even while off-screen (print plates). */
  eager?: boolean;
  /** Cover a tall frame without letterboxing. Preview picker only. */
  fit?: 'contain' | 'cover';
}) {
  const mode = pegGlyphMode(option.glyph);
  const scene = pegGlyphScene(option.glyph);
  const cinematic = !option.emoji && !isolated && Boolean(memoryAlphabetSceneAsset(option.id));
  return (
    <span
      className={cn(
        'peg-plate peg-art',
        size === 'sm' && 'peg-plate--sm',
        isolated && 'peg-art--isolated',
        className,
      )}
      data-tint={option.tint}
      data-system={option.system}
      data-glyph={option.glyph}
      data-mode={mode}
      data-scene={scene}
      data-cinematic={cinematic ? '' : undefined}
      // The picture's name is always rendered as text beside it, so the plate
      // itself would only repeat that name to a screen reader.
      aria-hidden
    >
      <PegScene
        option={option}
        isolated={isolated}
        sceneMoment={sceneMoment}
        eager={eager}
        fit={fit}
      />
      {cinematic && size === 'lg' ? <ContentMark /> : null}
      {watermark && size === 'lg' ? <PegSymbol value={watermark} /> : null}
    </span>
  );
});

/** The empty slot a peg shows until the learner picks a picture for it. */
export function PegPlateEmpty({ watermark }: { watermark: string }) {
  return (
    <span className="peg-plate peg-art peg-plate--empty" aria-hidden>
      <PegSymbol value={watermark} centered />
    </span>
  );
}

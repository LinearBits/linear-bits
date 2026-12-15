import { useState } from 'react';
import { CharacterAvatarPopover } from '@/components/shared/CharacterAvatarPopover';
import { CityGuideSigil } from '@/components/shared/CityGuideSigil';
import {
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  type BigOCityGuideId,
} from '@/lib/memory/bigOCityCastSummary';
import './city-guide-mark.css';

export { CityGuideSigil };

/**
 * A guide's face at chip/card scale. Decorative by contract: the adjacent
 * text carries the guide's name, so the mark itself is aria-hidden and an
 * image failure silently falls back to the district sigil.
 */
export function CityGuideMark({
  guideId,
  size = 'md',
  portraitUrl,
  hint = true,
}: {
  guideId: BigOCityGuideId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /**
   * Full 1024² CDN plate, for `xl` marks only. Passed in rather than read from
   * the cast, because resolving it needs the asset manifest and this component
   * renders inside the header avatar on first paint. Without it an `xl` mark
   * falls back to the 128² thumbnail rather than to a broken image.
   */
  portraitUrl?: string | undefined;
  /** Hover card with this guide's description. Off when a parent already shows it. */
  hint?: boolean;
}) {
  const [portraitFailed, setPortraitFailed] = useState(false);
  const guide = BIGO_CITY_CAST_SUMMARY_BY_ID[guideId];
  const face = portraitFailed ? (
    <CityGuideSigil guideId={guideId} />
  ) : (
    <img
      // Marks up to 44px take the 128² local thumbnail; only the companion
      // hero (`xl`, up to 10rem) keeps the full CDN plate.
      src={(size === 'xl' ? portraitUrl : undefined) ?? guide.portraitThumb}
      alt=""
      loading="lazy"
      onError={() => setPortraitFailed(true)}
    />
  );
  return (
    <span className="city-guide-mark" data-size={size} aria-hidden="true">
      {hint ? (
        <CharacterAvatarPopover
          className="char-avatar-popover--fill"
          name={guide.name}
          subtitle={guide.title}
          description={guide.description}
        >
          {face}
        </CharacterAvatarPopover>
      ) : (
        face
      )}
    </span>
  );
}

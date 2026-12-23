import type { ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';

export interface MapChromeProps {
  onBack: () => void;
  backLabel: string;
  /** Small eyebrow above the title, e.g. "Course map". */
  meta: string;
  title: string;
  icon?: ReactNode;
  trailing?: ReactNode;
}

/** The one chrome strip for canvas surfaces (atlas, course maps, labs hub). */
export function MapChrome({ onBack, backLabel, meta, title, icon, trailing }: MapChromeProps) {
  return (
    <div className="map-chrome border-border-default bg-studio">
      <button tabIndex={0} type="button" className="map-chrome__back" onClick={onBack}>
        <ArrowLeftIcon size={13} />
        {backLabel}
      </button>
      <span className="map-chrome__divider" aria-hidden="true" />
      <span className="map-chrome__titles">
        <small>{meta}</small>
        <span className="map-chrome__title-row">
          {icon ? (
            <span className="map-chrome__title-icon" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <strong>{title}</strong>
        </span>
      </span>
      {trailing ? <span className="map-chrome__trailing">{trailing}</span> : null}
    </div>
  );
}

import { useRef } from 'react';
import { PALACES, type Palace } from '@linearbits/rooms-3d/rooms';
import { plural } from '@/lib/utils/plural';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { WorldGlyph } from './studioGlyphs';
import { centerInStrip, useAlignOnResize } from './studioHooks';
import { StudioViewOptions } from './StudioViewOptions';
import { CollabSurfaceCapsule } from '@/hooks/useCollabSurface';
import type { StudioView } from './studioView';

const TITLE = '3D Rooms Studio';

/**
 * The world picker and view options kept in one static bar at the top of the studio.
 */
export function StudioHeader({
  palaceId,
  onWorld,
  view,
  onViewChange,
  onViewReset,
}: {
  readonly palaceId: string;
  readonly onWorld: (palace: Palace) => void;
  readonly view: StudioView;
  readonly onViewChange: (patch: Partial<StudioView>) => void;
  readonly onViewReset: () => void;
}) {
  useAppHeader({ title: TITLE });
  const worldsRef = useRef<HTMLElement>(null);
  useAlignOnResize(() => {
    const nav = worldsRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active && nav.scrollWidth > nav.clientWidth) centerInStrip(nav, active);
  }, palaceId);

  const worlds = (
    <nav ref={worldsRef} className="rooms-studio__worlds" aria-label="Choose a world">
      {PALACES.map((item) => (
        <button
          tabIndex={0}
          key={item.id}
          type="button"
          aria-current={item.id === palaceId ? 'page' : undefined}
          onClick={() => onWorld(item)}
        >
          <span className="rooms-studio__world-icon">
            <WorldGlyph id={item.id} />
          </span>
          <span>
            <strong>{item.name}</strong>
            <small>{item.tagline}</small>
          </span>
          <span className="rooms-studio__world-count rooms-studio__num">
            {item.rooms.length}
            <span className="rooms-studio__sr"> {plural(item.rooms.length, 'room')}</span>
          </span>
        </button>
      ))}
    </nav>
  );
  const options = (
    <>
      <CollabSurfaceCapsule variant="toolbar" />
      <StudioViewOptions view={view} onChange={onViewChange} onReset={onViewReset} />
    </>
  );

  return (
    <header className="rooms-studio__bar">
      <div className="rooms-studio__brand">
        <h1>{TITLE}</h1>
      </div>
      {worlds}
      {options}
    </header>
  );
}

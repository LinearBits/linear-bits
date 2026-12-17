import { useRef } from 'react';
import { PALACES, type Palace } from '@linearbits/rooms-3d/rooms';
import { plural } from '@/lib/utils/plural';
import {
  AppHeaderPageBar,
  useAppHeader,
  useAppHeaderPageBarInHeader,
} from '@/shell/AppHeaderContext';
import { WorldGlyph } from './studioGlyphs';
import { centerInStrip, useAlignOnResize } from './studioHooks';
import { StudioViewOptions } from './StudioViewOptions';
import { CollabSurfaceCapsule } from '@/hooks/useCollabSurface';
import type { StudioView } from './studioView';

const TITLE = '3D Rooms Studio';

/**
 * The world picker and view options. Inside the app header they ride in its
 * page bar, under the studio's name in the header row; without a header they
 * keep their own bar at the top of the studio.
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
  const inHeader = useAppHeaderPageBarInHeader();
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
          key={item.id}
          type="button"
          aria-current={item.id === palaceId ? 'page' : undefined}
          title={inHeader ? `${item.name}: ${item.tagline}` : undefined}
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

  if (!inHeader) {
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
  return (
    <>
      <h1 className="rooms-studio__sr">{TITLE}</h1>
      <AppHeaderPageBar className="rooms-studio-chrome">
        <div className="rooms-studio__bar" data-placement="header">
          {worlds}
          {options}
        </div>
      </AppHeaderPageBar>
    </>
  );
}

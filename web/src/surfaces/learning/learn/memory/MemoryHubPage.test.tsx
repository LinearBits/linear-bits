/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey } from '@/lib/siteConfig';

const flags = vi.hoisted(() => ({}) as Partial<Record<FeatureFlagKey, boolean>>);
const pageSeoSpy = vi.hoisted(() => vi.fn());
const appHeaderSpy = vi.hoisted(() => vi.fn());
const palaceSnapshot = vi.hoisted(() => ({
  lastPalaceId: null as string | null,
  remembered: {} as Record<string, number>,
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: FeatureFlagKey) => flags[key] ?? DEFAULT_FEATURE_FLAGS[key] ?? false,
}));

vi.mock('@/hooks/useDocumentTitle', () => ({
  usePageSeo: (opts: unknown) => pageSeoSpy(opts),
}));

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (opts: unknown) => appHeaderSpy(opts),
}));

vi.mock('@linearbits/rooms-3d/rooms', () => ({
  PALACES: [
    {
      id: 'algorithms-house',
      name: 'Algorithms House',
      tagline: 'Core algorithmic chambers',
      description: 'Walkable chambers',
      rooms: [
        {
          id: 'two-pointers',
          title: 'Two Pointers Hall',
          room: 'Two Pointers',
          floor: 'Ground Floor',
          useWhen: 'Use two converging indices on sorted arrays.',
          complexity: 'O(n) time, O(1) space',
        },
      ],
    },
  ],
  roomFor: () => undefined,
}));

vi.mock('@/lib/memory/memoryHubHosts', () => ({
  loadMemoryHubPatternVerse: () => import('../pattern-verse/PatternVerseGallery'),
  loadMemoryHubBible: async () => ({
    default: ({
      onCloseSection,
      activeChapterId,
      onCloseChapter,
      onOpenChapter,
      section,
      canvas,
      onOpenGrammarSpec,
      onExploreRooms,
    }: {
      onCloseSection: () => void;
      activeChapterId: string | null;
      section?: string;
      canvas?: import('react').ReactNode;
      onOpenChapter: (id: string) => void;
      onCloseChapter: () => void;
      onOpenGrammarSpec?: () => void;
      onExploreRooms: () => void;
    }) => (
      <div
        data-testid="hub-bible-view"
        data-chapter={activeChapterId ?? ''}
        data-section={section ?? ''}
      >
        {canvas}
        <a href="#memory-language-quiz-panel">Passport chapters</a>
        {section && (
          <button type="button" tabIndex={0} onClick={onCloseSection}>
            Close collection
          </button>
        )}
        {activeChapterId && (
          <button type="button" tabIndex={0} onClick={onCloseChapter}>
            Close chapter
          </button>
        )}
        <button tabIndex={0} type="button" onClick={() => onOpenChapter('search-and-order')}>
          Open Chapter 2
        </button>
        <button tabIndex={0} type="button" onClick={() => onOpenGrammarSpec?.()}>
          Open Grammar Spec
        </button>
        <button tabIndex={0} type="button" onClick={onExploreRooms}>
          Go to Rooms
        </button>
      </div>
    ),
  }),
  loadMemoryHubGrammarDrawer: async () => ({
    default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
      open ? (
        <div data-testid="hub-grammar-drawer">
          <button tabIndex={0} type="button" onClick={onClose}>
            Close Spec
          </button>
        </div>
      ) : null,
  }),
  loadMemoryHubRooms: async () => ({
    default: ({
      requestedRoomSlug,
      onGoFoyer,
    }: {
      requestedRoomSlug?: string;
      onGoFoyer?: () => void;
    }) => (
      <div data-testid="hub-rooms-view" data-slug={requestedRoomSlug ?? ''}>
        <button tabIndex={0} type="button" onClick={onGoFoyer}>
          Foyer
        </button>
      </div>
    ),
  }),
  loadMemoryHubCityStage: async () => ({
    BIG_O_CITY_WORLD_CARD: {
      id: 'big-o-city',
      kind: '3d',
      name: 'Big O City',
      eyebrow: '3D City',
      tagline: 'Neighborhoods for every algorithm family',
      roomCount: 12,
    },
    CityWorldStage: ({ onExit }: { onExit: () => void }) => (
      <div data-testid="hub-city-stage">
        <button tabIndex={0} type="button" onClick={onExit}>
          Exit City
        </button>
      </div>
    ),
  }),
  loadMemoryHubPalaceStage: async () => ({
    PALACE_WORLD_CARDS: [
      {
        id: 'array-city',
        kind: '2d',
        name: 'Array City',
        tagline: '2D Linear Palace',
        description: 'Sliding windows and two pointers',
        sceneCount: 4,
        roomCount: 4,
      },
    ],
    readPalaceWorldSnapshot: () => palaceSnapshot,
    completedScenesForPalace: () => 1,
    PalaceWorldStage: ({ worldId, onExit }: { worldId: string; onExit: () => void }) => (
      <div data-testid="hub-palace-stage" data-world={worldId}>
        <button tabIndex={0} type="button" onClick={onExit}>
          Exit Palace
        </button>
      </div>
    ),
  }),
}));

vi.mock('@/surfaces/learning/learn/mind-maps/MindMapsAtlasView', () => ({
  MindMapsAtlasView: ({ activeMapId }: { activeMapId?: string }) => (
    <div data-testid="hub-mind-maps" data-map={activeMapId ?? ''} />
  ),
}));

vi.mock('@/surfaces/learning/learn/memory-alphabet/MemoryAlphabetContent', () => ({
  MemoryAlphabetContent: () => <div data-testid="hub-alphabet" />,
}));

vi.mock('@/surfaces/learning/rooms-studio/RoomsStudioContent', () => ({
  RoomsStudioContent: ({
    forcedWorldId,
    onExitWorld,
  }: {
    forcedWorldId?: string;
    onExitWorld?: () => void;
  }) => (
    <div data-testid="hub-studio-stage" data-world={forcedWorldId ?? ''}>
      <button tabIndex={0} type="button" onClick={onExitWorld}>
        Exit Studio
      </button>
    </div>
  ),
}));

import { MemoryHubPage } from './MemoryHubPage';

describe('MemoryHubPage', () => {
  beforeEach(() => {
    palaceSnapshot.lastPalaceId = null;
    palaceSnapshot.remembered = {};
    for (const key of Object.keys(flags)) delete flags[key as FeatureFlagKey];
    pageSeoSpy.mockClear();
    appHeaderSpy.mockClear();
    window.history.replaceState(null, '', '/learn/memory');
  });

  it('mounts the Grammar tab by default with header title, SEO, chapter selection, and Grammar drawer', async () => {
    render(<MemoryHubPage />);

    expect(appHeaderSpy).toHaveBeenCalledWith({ title: 'Memory' });
    expect(pageSeoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/learn/memory',
        robots: 'index,follow',
        structuredData: expect.arrayContaining([expect.objectContaining({ '@type': 'WebPage' })]),
      }),
    );

    const bible = await screen.findByTestId('hub-bible-view');
    expect(bible.getAttribute('data-chapter')).toBe('');

    const overview = screen.getByRole('link', { name: 'Atlas overview' });
    expect(overview.getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Open Chapter 2' }));
    expect(window.location.pathname).toBe('/learn/memory/grammar/search-and-order');
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: '/learn/memory/grammar/search-and-order',
        robots: 'index,follow',
      }),
    );
    expect(screen.getByTestId('hub-bible-view').getAttribute('data-chapter')).toBe(
      'search-and-order',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Grammar Spec' }));
    expect(window.location.search).toBe('?drawer=grammar');
    expect(await screen.findByTestId('hub-grammar-drawer')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close Spec' }));
    expect(window.location.pathname).toBe('/learn/memory');
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('switches across all 4 consolidated tabs and updates pathname and SEO', async () => {
    render(<MemoryHubPage />);

    fireEvent.click(screen.getByRole('link', { name: 'Rooms & Scenes' }));
    expect(window.location.pathname).toBe('/learn/memory/rooms');
    expect(await screen.findByTestId('hub-rooms-view')).toBeTruthy();
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: '/learn/memory/rooms',
        title: 'Memory House & Scenes · LinearBits',
        robots: 'index,follow',
      }),
    );

    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Rooms & Scenes' })).getByRole('button', {
        name: 'Close to Memory atlas',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('link', { name: '2D/3D Worlds' }));
    expect(window.location.pathname).toBe('/learn/memory/worlds');
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: '/learn/memory/worlds',
        title: '2D Palaces & 3D Worlds · LinearBits',
        robots: 'index,follow',
        structuredData: expect.arrayContaining([expect.objectContaining({ '@type': 'ItemList' })]),
      }),
    );
    await waitFor(() => expect(screen.getByText('Array City')).toBeTruthy());

    // Filter worlds grid between All, 3D Worlds, and 2D Palaces.
    fireEvent.click(screen.getByRole('button', { name: /2D Palaces/i }));
    expect(screen.getByText('Array City')).toBeTruthy();
    expect(screen.queryByText('Big O City')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^3D Worlds/i }));
    expect(screen.getByText('Big O City')).toBeTruthy();
    expect(screen.queryByText('Array City')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close to Memory atlas' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('link', { name: 'Mind Maps & Alphabet' }));
    expect(window.location.pathname).toBe('/learn/memory/recall');
    expect(screen.getByTestId('hub-mind-maps')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Memory Alphabet' }));
    expect(window.location.pathname).toBe('/learn/memory/recall');
    expect(window.location.search).toBe('?view=alphabet');
    expect(screen.getByTestId('hub-alphabet')).toBeTruthy();

    expect(screen.queryByRole('link', { name: 'Code to Pattern' })).toBeNull();
  });

  it('finds chapter names and opens the selected catalog material from a fragment or Back', async () => {
    render(<MemoryHubPage />);
    const bible = await screen.findByTestId('hub-bible-view');
    const search = screen.getByRole('searchbox', { name: 'Search Memory catalog' });
    fireEvent.change(search, { target: { value: 'Tell the searches apart' } });
    fireEvent.click(screen.getByRole('link', { name: 'Tell the searches apart' }));
    expect(bible.getAttribute('data-chapter')).toBe('search-and-order');
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('link', { name: 'Palace wings' }));
    expect(bible.getAttribute('data-section')).toBe('wings');
    window.history.pushState(null, '', '/learn/memory#appliance-sliding-window');
    fireEvent(window, new Event('hashchange'));
    expect(bible.getAttribute('data-section')).toBe('appliances');
    window.history.replaceState(null, '', '/learn/memory#cast');
    fireEvent(window, new Event('popstate'));
    expect(bible.getAttribute('data-section')).toBe('cast');
  });

  it('returns from a chapter to the collection that opened it', async () => {
    render(<MemoryHubPage />);
    const reader = await screen.findByTestId('hub-bible-view');
    fireEvent.click(screen.getByRole('link', { name: 'Palace wings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Chapter 2' }));
    expect(window.location.pathname).toBe('/learn/memory/grammar/search-and-order');
    fireEvent.click(screen.getByRole('button', { name: 'Close chapter' }));
    await waitFor(() => expect(window.location.pathname).toBe('/learn/memory'));
    expect(reader.getAttribute('data-section')).toBe('wings');
    expect(reader.getAttribute('data-chapter')).toBe('');
  });

  it('returns a passport fragment to its original atlas entry with tracking parameters', async () => {
    window.history.replaceState(null, '', '/learn/memory?utm_source=reader');
    render(<MemoryHubPage />);
    const reader = await screen.findByTestId('hub-bible-view');
    fireEvent.click(screen.getByRole('link', { name: 'Passport chapters' }));
    expect(reader.getAttribute('data-section')).toBe('chapters');
    fireEvent.click(screen.getByRole('button', { name: 'Close collection' }));
    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(window.location.search).toBe('?utm_source=reader');
  });

  it('uses the selected 2D palace title and still rejects unknown worlds', async () => {
    window.history.replaceState(null, '', '/learn/memory/worlds');
    const hub = render(<MemoryHubPage />);
    fireEvent.click(await screen.findByText('Array City'));
    expect(window.location.search).toBe('?kind=2d');
    await screen.findByTestId('hub-palace-stage');
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Array City · LinearBits' }),
    );
    hub.unmount();
    window.history.replaceState(null, '', '/learn/memory/worlds/unknown?kind=2d');
    render(<MemoryHubPage />);
    await screen.findByTestId('hub-palace-stage');
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'World not found · LinearBits',
        robots: 'noindex,nofollow',
      }),
    );
  });

  it('searches worlds, filters palace progress and resumes the last visit', async () => {
    palaceSnapshot.lastPalaceId = 'array-city';
    palaceSnapshot.remembered = { 'array-city': 1 };
    window.history.replaceState(null, '', '/learn/memory/worlds?kind=2d');
    render(<MemoryHubPage />);
    const search = await screen.findByRole('searchbox', { name: 'Search worlds' });
    fireEvent.change(search, { target: { value: 'sliding windows' } });
    expect(screen.getByText('Array City')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Palace progress' }), {
      target: { value: 'complete' },
    });
    expect(screen.getByText('No worlds match these filters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume Array City' }));
    expect((await screen.findByTestId('hub-palace-stage')).getAttribute('data-world')).toBe(
      'array-city',
    );
  });

  it('hydrates deep-linked room slug, world stage, and ?view=alphabet URLs directly', async () => {
    window.history.replaceState(null, '', '/learn/memory/rooms/two-sum');
    const first = render(<MemoryHubPage />);
    const rooms = await screen.findByTestId('hub-rooms-view');
    expect(rooms.getAttribute('data-slug')).toBe('two-sum');
    first.unmount();

    window.history.replaceState(null, '', '/learn/memory/worlds/algorithms-house');
    const world = render(<MemoryHubPage />);
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: '/learn/memory/worlds/algorithms-house',
        title: 'Algorithms House · LinearBits',
        robots: 'index,follow',
      }),
    );
    world.unmount();

    window.history.replaceState(null, '', '/learn/memory/worlds/array-city?kind=2d');
    const second = render(<MemoryHubPage />);
    expect(pageSeoSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        robots: 'noindex,nofollow',
      }),
    );
    const palace = await screen.findByTestId('hub-palace-stage');
    expect(palace.getAttribute('data-world')).toBe('array-city');
    await waitFor(() =>
      expect(pageSeoSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Array City · LinearBits', robots: 'noindex,nofollow' }),
      ),
    );
    second.unmount();

    window.history.replaceState(null, '', '/learn/memory/recall/graphs');
    const third = render(<MemoryHubPage />);
    expect(screen.getByTestId('hub-mind-maps').getAttribute('data-map')).toBe('graphs');
    third.unmount();

    window.history.replaceState(null, '', '/learn/memory/recall?view=alphabet');
    render(<MemoryHubPage />);
    expect(screen.getByTestId('hub-alphabet')).toBeTruthy();
  });

  it('serves a searchable cast when Pattern Verse is enabled without Memory Language', async () => {
    flags.memory_language = false;
    flags.pattern_verse = true;
    window.history.replaceState(null, '', '/learn/memory#cast');
    render(<MemoryHubPage />);
    expect(screen.getByRole('link', { name: 'Pattern Verse' })).toBeTruthy();
    const search = await screen.findByRole('searchbox', { name: 'Search cast' });
    fireEvent.change(search, { target: { value: 'Strings' } });
    expect(screen.getByRole('heading', { name: 'Buffer' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Bitty' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show rooms' }));
    expect(screen.getByText(/String Lightworks/).closest('details')?.open).toBe(true);
  });

  it('hides feature-gated tabs when their underlying surface flags are off', () => {
    flags.memory_rooms = false;
    flags.scenes = false;
    flags.mind_maps = false;
    flags.memory_alphabet = false;

    render(<MemoryHubPage />);
    expect(screen.getByRole('link', { name: 'Grammar' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '2D/3D Worlds' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Rooms & Scenes' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Mind Maps & Alphabet' })).toBeNull();
  });
});

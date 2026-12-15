import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GameArt } from './gameArt';
import { PARTY_SCENES } from './gameArtPartyScenes';
import { PUZZLE_SCENES } from './gameArtPuzzleScenes';

const DEFAULT_SCENE_MARK = 'x="128" y="72"';
const SCENE_IDS = [...Object.keys(PARTY_SCENES), ...Object.keys(PUZZLE_SCENES)];

describe('GameArt', () => {
  it('keeps every game its own scene after the split', () => {
    expect(SCENE_IDS).toHaveLength(10);
    expect(new Set(SCENE_IDS).size).toBe(SCENE_IDS.length);
    for (const id of SCENE_IDS) {
      expect(renderToStaticMarkup(<GameArt gameId={id} />)).not.toContain(DEFAULT_SCENE_MARK);
    }
  });

  it('falls back to the default scene for a game without art', () => {
    expect(renderToStaticMarkup(<GameArt gameId="no-such-game" />)).toContain(DEFAULT_SCENE_MARK);
  });

  it('animates only when asked', () => {
    expect(renderToStaticMarkup(<GameArt gameId="jigsaw" />)).toContain('art-float');
    expect(renderToStaticMarkup(<GameArt gameId="jigsaw" animated={false} />)).not.toContain(
      'art-',
    );
  });
});

import { useId, useRef, useState } from 'react';
import { pegGlyph, pegGlyphScene } from './pegGlyphs';
import { PegSceneCast, pegSceneCharacter } from './PegSceneCast';
import { PegSceneForeground, PegSceneLighting } from './PegSceneBackdrop';
import { PegSceneInteraction, pegSceneAction, pegSceneSubjectPose } from './PegSceneInteraction';
import { PegHeartScene } from './PegHeartScene';
import { memoryHouseAddress } from './memoryHouseModel';
import { MemoryHouseInterior } from './MemoryHouseInterior';
import { PegAuthoredScene } from './PegAuthoredScene';
import { memoryAlphabetSceneAsset } from './memoryAlphabetSceneAssets.generated';
import { useNearViewport } from './useNearViewport';
import type { SceneMoment } from './pegSceneStories';
import type { PegOption } from './pegs';

export function PegScene({
  option,
  isolated = false,
  sceneMoment = 'reveal',
  stageOnly = false,
  eager = false,
  fit = 'contain',
}: {
  option: PegOption;
  isolated?: boolean;
  sceneMoment?: SceneMoment;
  stageOnly?: boolean;
  /** Fetch the picture now, even off-screen (print plates). */
  eager?: boolean;
  fit?: 'contain' | 'cover';
}) {
  const id = `peg-scene-${useId().replace(/:/g, '')}`;
  const cinematicRef = useRef<SVGSVGElement>(null);
  const Glyph = pegGlyph(option.glyph);
  const scene = pegGlyphScene(option.glyph);
  const character = pegSceneCharacter(option.glyph);
  const action = pegSceneAction(option.glyph, character);
  const cinematicScene =
    !option.emoji && !isolated && !stageOnly ? memoryAlphabetSceneAsset(option.id) : undefined;
  const cinematicSrc = cinematicScene?.src;
  const loadedSrcsRef = useRef<Set<string> | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  // SVG <image> fetches as soon as it has an href and has no loading=lazy, so
  // the href waits until the plate nears the viewport.
  const showPicture = useNearViewport(cinematicRef, eager || !cinematicScene);
  const isLoading = Boolean(
    cinematicSrc &&
    showPicture &&
    loadedSrc !== cinematicSrc &&
    !loadedSrcsRef.current?.has(cinematicSrc),
  );
  if (cinematicScene) {
    return (
      <svg
        ref={cinematicRef}
        className="peg-art__drawing peg-art__drawing--cinematic"
        data-memory-scene={option.id}
        data-scene-moment={sceneMoment}
        data-loading={isLoading ? 'true' : undefined}
        viewBox={`0 0 ${cinematicScene.width} ${cinematicScene.height}`}
        preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
        focusable="false"
        aria-hidden
      >
        {/* Keying by src unmounts the prior SVG <image> immediately when stepping
            between pegs (e.g. D -> O -> G), preventing the browser from painting
            the previous peg's bitmap while the new asset downloads. */}
        <image
          key={cinematicScene.src}
          href={showPicture ? cinematicScene.src : undefined}
          data-src={cinematicScene.src}
          width={cinematicScene.width}
          height={cinematicScene.height}
          preserveAspectRatio="xMidYMid meet"
          onLoad={() => {
            if (!loadedSrcsRef.current) loadedSrcsRef.current = new Set();
            loadedSrcsRef.current.add(cinematicScene.src);
            setLoadedSrc(cinematicScene.src);
          }}
          onError={() => {
            setLoadedSrc(cinematicScene.src);
          }}
        />
      </svg>
    );
  }
  if (option.glyph === 'heart' && !option.emoji && !isolated) {
    return (
      <PegHeartScene
        id={id}
        moment={sceneMoment}
        stageOnly={stageOnly}
        roomIndex={memoryHouseAddress(option).roomIndex}
      />
    );
  }
  if (!option.emoji && !isolated) {
    return <PegAuthoredScene option={option} id={id} moment={sceneMoment} stageOnly={stageOnly} />;
  }
  return (
    <svg className="peg-art__drawing" viewBox="0 0 240 240" focusable="false" aria-hidden>
      {!isolated && (
        <>
          <PegSceneLighting id={id} />
          {!stageOnly && (
            <MemoryHouseInterior roomIndex={memoryHouseAddress(option).roomIndex} id={id} compact />
          )}
          <g data-scene-depth="grounding">
            <ellipse
              cx="139"
              cy="212"
              rx="89"
              ry="18"
              fill={`url(#${id}-shade)`}
              opacity={action === 'lift' ? '.48' : '1'}
            />
            {action !== 'lift' && (
              <ellipse cx="139" cy="210" rx="49" ry="4" fill="#294047" opacity=".14" />
            )}
          </g>
        </>
      )}
      <g
        data-scene-depth={isolated ? undefined : 'subject'}
        transform={isolated ? undefined : pegSceneSubjectPose(action)}
        filter={isolated ? undefined : `url(#${id}-subject)`}
      >
        {option.emoji ? (
          <text className="peg-plate__emoji" x="126" y="186" textAnchor="middle" fontSize="162">
            {option.emoji}
          </text>
        ) : option.glyph === 'tya-twins' ? (
          <svg
            className="peg-art__subject"
            x="12"
            y="6"
            width="220"
            height="218"
            viewBox="0 0 224 224"
          >
            <PegSceneCast character="tya" x={6} y={2} height={205} />
            <PegSceneCast character="tya" x={116} y={2} height={205} />
          </svg>
        ) : (
          <Glyph
            className="peg-art__subject"
            x={isolated ? 4 : 14}
            y={isolated ? 4 : 6}
            width={isolated ? 232 : 220}
            height={isolated ? 232 : 218}
            strokeWidth={1.45}
          />
        )}
      </g>
      {!isolated && (
        <>
          <PegSceneInteraction action={action} character={character} glyph={option.glyph} id={id} />
          {!stageOnly && <PegSceneForeground scene={scene} id={id} />}
        </>
      )}
    </svg>
  );
}

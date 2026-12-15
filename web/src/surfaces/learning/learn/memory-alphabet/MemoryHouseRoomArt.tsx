import { useId } from 'react';
import { MemoryHouseInterior } from './MemoryHouseInterior';
import { memoryHousePlace, MEMORY_HOUSE_ROUTE } from './memoryHouseModel';
import { pegGlyphMode } from './pegGlyphs';
import { PegScene } from './PegScene';
import { pegById, pegOption } from './pegs';
import type { SceneMoment } from './pegSceneStories';
import './memory-alphabet-art.css';

export function MemoryHouseRoomArt({
  roomIndex,
  choices,
  selectedIndex,
  moment,
  concealed = false,
  revealed = false,
  focus = false,
}: {
  roomIndex: number;
  choices: Readonly<Record<string, string>>;
  selectedIndex: number;
  moment: SceneMoment;
  concealed?: boolean;
  revealed?: boolean;
  focus?: boolean;
}) {
  const id = `memory-house-${useId().replace(/:/g, '')}`;
  const selectedPlace = memoryHousePlace(roomIndex, selectedIndex % 6);
  const viewBox = focus
    ? `${selectedPlace.x - 18} ${selectedPlace.y - 18} ${selectedPlace.size + 36} ${selectedPlace.size + 36}`
    : '0 0 960 680';
  return (
    <svg
      className="memory-house__art"
      viewBox={viewBox}
      focusable="false"
      aria-hidden
      data-house-view={focus ? 'detail' : 'room'}
    >
      <g transform="scale(4 2.8333333333)">
        <MemoryHouseInterior roomIndex={roomIndex} id={id} />
      </g>
      {MEMORY_HOUSE_ROUTE.slice(roomIndex * 6, roomIndex * 6 + 6).map((address) => {
        const place = memoryHousePlace(roomIndex, address.placeIndex);
        const option = pegOption(pegById(address.pegId)!, choices[address.pegId]);
        const current = address.index === selectedIndex;
        if (focus && !current) return null;
        const visible = !concealed || (current && revealed);
        return (
          <g key={address.pegId} data-house-locus={place.id} data-house-symbol={address.symbol}>
            <ellipse
              cx={place.x + place.size * 0.56}
              cy={place.y + place.size * 0.91}
              rx={place.size * 0.46}
              ry={place.size * 0.09}
              fill={current ? '#fff3bf' : '#496766'}
              opacity={current ? '.68' : '.11'}
            />
            {visible && option && (
              <svg
                x={place.x}
                y={place.y}
                width={place.size}
                height={place.size}
                viewBox="0 0 240 240"
                overflow="visible"
              >
                <g
                  className="peg-plate peg-art memory-house__object"
                  data-tint={option.tint}
                  data-mode={pegGlyphMode(option.glyph)}
                >
                  <PegScene option={option} stageOnly sceneMoment={current ? moment : 'reveal'} />
                </g>
              </svg>
            )}
          </g>
        );
      })}
    </svg>
  );
}

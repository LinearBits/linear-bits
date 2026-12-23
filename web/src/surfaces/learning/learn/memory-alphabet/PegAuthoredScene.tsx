import { pegGlyph } from './pegGlyphs';
import { PegSceneLighting } from './PegSceneBackdrop';
import { MemoryHouseInterior } from './MemoryHouseInterior';
import { memoryHouseAddress } from './memoryHouseModel';
import { PegSceneCast, pegSceneCharacter } from './PegSceneCast';
import { PEG_SCENE_STORIES, type SceneMoment } from './pegSceneStories';
import type { PegOption } from './pegs';
import {
  ContactFlash,
  PhysicalEffects,
  SceneTool,
  subjectPose,
  Surprise,
} from './PegAuthoredSceneParts';
import './memory-alphabet-scene-stories.css';

const CAST_CONTACTS = {
  tya: { grip: [0.82, 0.7], mouth: [0.51, 0.34] },
  leo: { grip: [0.81, 0.65], mouth: [0.5, 0.32] },
  ness: { grip: [0.71, 0.43], mouth: [0.51, 0.25] },
  link: { grip: [0.9, 0.65], mouth: [0.52, 0.29] },
  bruno: { grip: [0.81, 0.62], mouth: [0.54, 0.22] },
  buffer: { grip: [0.94, 0.58], mouth: [0.94, 0.58] },
} as const;

export function PegAuthoredScene({
  option,
  id,
  moment,
  stageOnly = false,
}: {
  option: PegOption;
  id: string;
  moment: SceneMoment;
  stageOnly?: boolean;
}) {
  const story = PEG_SCENE_STORIES[option.glyph as Exclude<PegOption['glyph'], 'heart'>];
  const [action] = story;
  const Glyph = pegGlyph(option.glyph);
  const character = pegSceneCharacter(option.glyph);
  const low = character === 'buffer';
  const ready = moment === 'windup';
  const split = ['smash', 'pop', 'portal'].includes(action);
  const openSideways = [
    'book',
    'notebook',
    'door',
    'gate',
    'house',
    'castle',
    'university',
    'vault',
    'chess-rooks',
    'cloud-circus-4',
    'tent',
  ].includes(option.glyph);
  const recoil =
    !ready &&
    ['smash', 'pop', 'blast', 'squeeze', 'tickle', 'beam', 'portal', 'bounce'].includes(action);
  const characterAngle = ready ? 9 : recoil ? -16 : -10;
  const airborne = !ready && action === 'launch';
  const actorX = low ? 11 : 19;
  const actorY = low ? 169 : 128;
  const actorHeight = low ? 54 : 97;
  const actorWidth = actorHeight * (low ? 1.32 : character === 'bruno' ? 0.76 : 0.51);
  const radians = (characterAngle * Math.PI) / 180;
  const actorPoint = (x: number, y: number) => ({
    x: 44 + (x - 44) * Math.cos(radians) - (y - 222) * Math.sin(radians) + (recoil ? 3 : 0),
    y: 222 + (x - 44) * Math.sin(radians) + (y - 222) * Math.cos(radians) - (airborne ? 21 : 0),
  });
  const contact = CAST_CONTACTS[character];
  const grip = actorPoint(
    actorX + actorWidth * contact.grip[0],
    actorY + actorHeight * contact.grip[1],
  );
  const mouth = actorPoint(
    actorX + actorWidth * contact.mouth[0],
    actorY + actorHeight * contact.mouth[1],
  );
  return (
    <svg
      className="peg-art__drawing peg-authored-scene"
      viewBox="0 0 240 240"
      focusable="false"
      aria-hidden
      data-story-glyph={option.glyph}
      data-story-moment={moment}
    >
      <PegSceneLighting id={id} />
      <defs>
        <radialGradient id={`${id}-reveal`}>
          <stop stopColor="#fff4b2" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff1bb" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-left`}>
          {action === 'portal' ? (
            <rect width={openSideways ? 151 : 240} height={openSideways ? 240 : 135} />
          ) : (
            <path d="M0 0h151v110l-8 15 12 12-12 15 10 16-8 12 6 60H0Z" />
          )}
        </clipPath>
        <clipPath id={`${id}-right`}>
          {action === 'portal' ? (
            <rect
              x={openSideways ? 151 : 0}
              y={openSideways ? 0 : 135}
              width={openSideways ? 89 : 240}
              height={openSideways ? 240 : 105}
            />
          ) : (
            <path d="M151 0h89v240h-89l-6-60 8-12-10-16 12-15-12-12 8-15Z" />
          )}
        </clipPath>
      </defs>
      {!stageOnly && (
        <MemoryHouseInterior roomIndex={memoryHouseAddress(option).roomIndex} id={id} compact />
      )}
      <ellipse
        cx="151"
        cy="210"
        rx="68"
        ry="15"
        fill={`url(#${id}-shade)`}
        data-scene-depth="grounding"
        opacity={airborne ? 0.45 : 1}
      />
      <svg
        className="peg-art__subject"
        width="240"
        height="240"
        viewBox="0 0 240 240"
        overflow="visible"
      >
        <defs>
          <g id={`${id}-object`}>
            {option.glyph === 'tya-twins' ? (
              <>
                <PegSceneCast character="tya" x={80} y={87} height={116} />
                <PegSceneCast character="tya" x={143} y={87} height={116} />
              </>
            ) : (
              <Glyph x={68} y={69} width={160} height={151} strokeWidth={1.35} />
            )}
          </g>
        </defs>
        <g
          data-scene-depth="subject"
          data-memory-object={option.glyph}
          filter={`url(#${id}-subject)`}
        >
          {split ? (
            <>
              <use href={`#${id}-object`} opacity={ready ? 1 : 0} />
              <g
                className="peg-story__move"
                opacity={ready ? 0 : 1}
                transform={
                  ready
                    ? 'translate(0 0)'
                    : action === 'portal' && !openSideways
                      ? 'translate(0 -23) rotate(-14 91 135)'
                      : 'translate(-12 4) rotate(-10 132 181)'
                }
              >
                <use href={`#${id}-object`} clipPath={`url(#${id}-left)`} />
              </g>
              <g
                className="peg-story__move"
                opacity={ready ? 0 : 1}
                transform={
                  ready
                    ? 'translate(0 0)'
                    : action === 'portal' && !openSideways
                      ? 'translate(0 9)'
                      : 'translate(11 3) rotate(12 173 181)'
                }
              >
                <use href={`#${id}-object`} clipPath={`url(#${id}-right)`} />
              </g>
            </>
          ) : (
            <g className="peg-story__move" transform={subjectPose(action, moment)}>
              <use href={`#${id}-object`} />
            </g>
          )}
        </g>
      </svg>
      <PhysicalEffects action={action} moment={moment} id={id} glyph={option.glyph} />
      <g data-scene-cue="location" data-scene-action={action}>
        <ellipse cx="46" cy="227" rx="31" ry="7" fill={`url(#${id}-shade)`} />
        <g
          className="peg-story__move"
          transform={`translate(${recoil ? 3 : 0} ${airborne ? -21 : 0}) rotate(${characterAngle} 44 222)`}
          data-scene-reaction={
            ready ? 'effort' : airborne ? 'airborne' : recoil ? 'recoil' : 'off-balance'
          }
        >
          <PegSceneCast character={character} x={actorX} y={actorY} height={actorHeight} />
        </g>
        <SceneTool action={action} moment={moment} glyph={option.glyph} grip={grip} mouth={mouth} />
        <g
          className="peg-story__fade"
          opacity={ready ? 0.5 : 1}
          transform={`translate(${low ? 31 : 37} ${low ? 168 : airborne ? 104 : 122})`}
          data-scene-reaction={ready ? 'concentration' : 'astonished'}
        >
          <path
            d="M-8-5v-10m11 9 5-8m-23 9-5-6"
            stroke="#fff5d1"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M-8-5v-10m11 9 5-8m-23 9-5-6"
            stroke="#d29853"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M-15 2q-10 6-6 10 7 3 6-10Z" fill="#8dd3e7" stroke="#efffff" strokeWidth="1" />
        </g>
        <path
          d="M9 229q-2-9 5-8 5-5 9 1m-18 9h17m4 1h9"
          fill="none"
          stroke="#fff0c7"
          strokeWidth="2"
          opacity={ready ? 0 : 0.8}
        />
      </g>
      <g className="peg-story__fade" opacity={moment === 'impact' ? 1 : 0}>
        <ContactFlash x={action === 'stamp' ? 133 : 112} y={action === 'stamp' ? 204 : 143} />
      </g>
      <Surprise
        option={option}
        action={action}
        moment={moment}
        id={id}
        reserveSubject={
          option.system === 'count' ||
          /^(moon-diner|undersea-heist|cloud-circus)-/.test(option.glyph)
        }
      />
      {!stageOnly && (
        <rect
          x="0"
          y="0"
          width="240"
          height="240"
          fill={`url(#${id}-vignette)`}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

import { forwardRef } from 'react';
import type { MemoryAlphabetRoomItem } from '@/store/user-prefs/memoryAlphabetRoom';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { pegGlyph } from './pegGlyphs';
import { pegById, pegOption, type PegOption } from './pegs';
import { SpatialCueArt } from './spatialRoomGlyphs';
import { ROOM_TIME_CUES } from './spatialRoomCues';
import { roomClockHands, roomItemSentence, roomLocusLabel } from './spatialRoomModel';

export const RoomItemArtwork = forwardRef<
  SVGSVGElement,
  {
    item: MemoryAlphabetRoomItem;
    option?: PegOption;
    className?: string;
    language?: MemoryAlphabetLanguage;
    showCaption?: boolean;
  }
>(function RoomItemArtwork(
  { item, option: suppliedOption, className, language = 'en', showCaption = true },
  ref,
) {
  const peg = pegById(item.pegId);
  const option = suppliedOption ?? (peg ? pegOption(peg, item.optionId) : undefined);
  const Glyph = option ? pegGlyph(option.glyph) : null;
  const TimeGlyph = ROOM_TIME_CUES.find((cue) => cue.id === item.timeCue)?.glyph;
  const hands = roomClockHands(item.time);
  const description = roomItemSentence(item, option?.name ?? item.pegId, language);
  return (
    <svg
      ref={ref}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 240"
      role="img"
      direction="ltr"
      aria-label={description}
      style={{ color: '#243f4b' }}
    >
      <title>{description}</title>
      <rect x="1" y="1" width="238" height="238" rx="24" fill="#f3f9f5" stroke="#c4d9d3" />
      <path d="M1 152Q116 126 239 152V215Q239 239 215 239H25Q1 239 1 215Z" fill="#e5efe7" />
      <SpatialCueArt
        id={item.cueId}
        x={30}
        y={5}
        width={180}
        height={180}
        aria-hidden
        subject={
          option?.emoji ? (
            <text
              x="12"
              y="18"
              textAnchor="middle"
              fontSize="19"
              fill="#254651"
              fontFamily="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif"
            >
              {option.emoji}
            </text>
          ) : Glyph ? (
            <Glyph width={24} height={24} strokeWidth={1.6} color="#254651" />
          ) : undefined
        }
      />
      {showCaption ? (
        <text
          x={language === 'ar' ? 224 : 16}
          y="194"
          direction={language === 'ar' ? 'rtl' : 'ltr'}
          unicodeBidi="isolate"
          textAnchor="start"
          fontSize="12"
          fontWeight="700"
          fontFamily="system-ui, sans-serif"
          fill="#294c46"
        >
          {roomLocusLabel(item.locus, language)}
        </text>
      ) : null}
      <g transform="translate(16 207)">
        {TimeGlyph ? (
          <TimeGlyph width={23} height={23} aria-hidden />
        ) : (
          <circle cx="11.5" cy="11.5" r="8" fill="#ebc776" />
        )}
        <text
          x="31"
          y="17"
          direction="ltr"
          unicodeBidi="isolate"
          textAnchor="start"
          fontSize="16"
          fontWeight="700"
          fontFamily="system-ui, sans-serif"
          fill="#294c46"
        >
          {item.time}
        </text>
      </g>
      {hands ? (
        <g transform="translate(194 200)" data-room-clock={item.time}>
          <circle cx="16" cy="16" r="17" fill="#fff9ec" stroke="#52776f" strokeWidth="1.5" />
          {[0, 90, 180, 270].map((angle) => (
            <path
              key={angle}
              d="M16 2v3"
              transform={`rotate(${angle} 16 16)`}
              stroke="#52776f"
              strokeWidth="1.5"
            />
          ))}
          <path
            data-clock-hand="hour"
            d="M16 16V7"
            transform={`rotate(${hands.hourDegrees} 16 16)`}
            stroke="#294c46"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            data-clock-hand="minute"
            d="M16 16V3"
            transform={`rotate(${hands.minuteDegrees} 16 16)`}
            stroke="#d28a35"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="16" cy="16" r="2" fill="#294c46" />
        </g>
      ) : null}
    </svg>
  );
});

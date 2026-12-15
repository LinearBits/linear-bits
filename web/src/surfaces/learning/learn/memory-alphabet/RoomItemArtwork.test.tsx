/** @vitest-environment happy-dom */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MemoryAlphabetRoomItem } from '@/store/user-prefs/memoryAlphabetRoom';
import { RoomItemArtwork } from './RoomItemArtwork';
import { roomClockHands, roomItemSentence, ROOM_LOCI } from './spatialRoomModel';
import { serializeRoomItemSvg } from './spatialRoomExport';
import { pegById } from './pegs';

const item: MemoryAlphabetRoomItem = {
  id: 'test-room-item',
  locus: 'left-wall',
  cueId: 'inside',
  pegId: 'a',
  optionId: 'a-apple',
  memory: 'Bring my notebook.',
  timeCue: 'custom',
  time: '08:30',
};

describe('portable spatial room artwork', () => {
  it('draws the chosen picture inside the spatial cue and matches both hands to the chosen time', () => {
    const { container } = render(<RoomItemArtwork item={item} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-label')).toContain('Apple is inside a clear jar at 08:30');
    expect(svg.querySelector('[data-clock-hand="hour"]')?.getAttribute('transform')).toBe(
      'rotate(255 16 16)',
    );
    expect(svg.querySelector('[data-clock-hand="minute"]')?.getAttribute('transform')).toBe(
      'rotate(180 16 16)',
    );
    expect(svg.querySelectorAll('svg').length).toBeGreaterThan(1);
    expect(svg.querySelector('foreignObject')).toBeNull();
  });
  it('exports a self-contained SVG with a stable position, actual time, and safely escaped memory text', () => {
    const { container } = render(
      <RoomItemArtwork
        item={{ ...item, memory: '<script>not executable</script>' }}
        className="room-art"
      />,
    );
    const svg = container.querySelector('svg')!;
    const source = serializeRoomItemSvg(svg, item, 'My <room>');
    const exported = new DOMParser().parseFromString(source, 'image/svg+xml');
    expect(exported.querySelector('parsererror')).toBeNull();
    expect(exported.querySelector('script, foreignObject, image')).toBeNull();
    const metadata = JSON.parse(exported.querySelector('metadata')!.textContent!);
    expect(metadata.schema).toBe('linearbits.memory-room.item');
    expect(metadata.position).toMatchObject({ locus: 'left-wall', x: 22, y: 39 });
    expect(metadata.time).toBe('08:30');
    expect(metadata.roomTitle).toBe('My <room>');
    expect(svg.getAttribute('class')).toBe('room-art');
    expect(exported.documentElement.getAttribute('width')).toBe('720');
    expect(source).not.toContain('<script>');
  });
  it('keeps physical room coordinates stable across interface languages', () => {
    expect(ROOM_LOCI.map((locus) => locus.id)).toEqual([
      'entry',
      'left-wall',
      'back-wall',
      'right-wall',
      'center',
      'floor',
    ]);
    expect(roomItemSentence(item, 'Apple', 'ar')).toContain('08:30');
    expect(roomItemSentence(item, 'Apple', 'fr')).toContain('dans un bocal transparent');
  });
  it('keeps Arabic captions and clock digits positioned consistently after export', () => {
    const { container } = render(
      <div dir="rtl">
        <RoomItemArtwork item={item} language="ar" />
      </div>,
    );
    const source = serializeRoomItemSvg(container.querySelector('svg')!, item, 'غرفتي');
    const exported = new DOMParser().parseFromString(source, 'image/svg+xml');
    const caption = exported.querySelector('text[direction="rtl"]')!;
    expect(caption.getAttribute('x')).toBe('224');
    expect(caption.getAttribute('text-anchor')).toBe('start');
    const time = [...exported.querySelectorAll('text')].find(
      (text) => text.textContent === '08:30',
    )!;
    expect(time.getAttribute('direction')).toBe('ltr');
    expect(time.getAttribute('unicode-bidi')).toBe('isolate');
  });
  it('gives personal emoji a visible fallback paint in portable artwork', () => {
    const { container } = render(
      <RoomItemArtwork item={item} option={{ ...pegById('a')!.options[0]!, emoji: '🍎' }} />,
    );
    const emoji = [...container.querySelectorAll('text')].find(
      (text) => text.textContent === '🍎',
    )!;
    expect(emoji.getAttribute('fill')).toBe('#254651');
    expect(emoji.getAttribute('font-family')).toContain('Emoji');
  });
  it('rejects invalid times instead of silently drawing a misleading clock', () => {
    expect(roomClockHands('24:00')).toBeNull();
    expect(roomClockHands('12:60')).toBeNull();
    expect(roomClockHands('12:00')).toEqual({ hourDegrees: 0, minuteDegrees: 0 });
    expect(roomClockHands('23:59')).toEqual({ hourDegrees: 359.5, minuteDegrees: 354 });
  });
});

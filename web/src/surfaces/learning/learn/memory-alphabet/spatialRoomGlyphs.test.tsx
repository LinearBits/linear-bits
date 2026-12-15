/** @vitest-environment happy-dom */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ROOM_TIME_CUES, SPATIAL_ROOM_CUES } from './spatialRoomCues';
import { SpatialCueArt } from './spatialRoomGlyphs';

describe('personal room cues', () => {
  it('keeps twelve stable spatial meanings with bounded item positions', () => {
    expect(SPATIAL_ROOM_CUES.map((cue) => cue.id)).toEqual([
      'inside',
      'under',
      'on-top',
      'above',
      'behind',
      'in-front',
      'between',
      'beside',
      'entry',
      'corner',
      'near',
      'far',
    ]);
    for (const cue of SPATIAL_ROOM_CUES) {
      const { x, y, size } = cue.subjectPosition;
      expect(x, cue.id).toBeGreaterThanOrEqual(0);
      expect(y, cue.id).toBeGreaterThanOrEqual(0);
      expect(size, cue.id).toBeGreaterThan(0);
      expect(x + size, cue.id).toBeLessThanOrEqual(24);
      expect(y + size, cue.id).toBeLessThanOrEqual(24);
      expect(cue.name.length, cue.id).toBeGreaterThan(2);
      expect(cue.meaning.length, cue.id).toBeGreaterThan(20);
      expect(cue.prompt.length, cue.id).toBeGreaterThan(30);
    }
  });

  it('renders one gold item per cue without external images, embedded HTML, or SVG text', () => {
    const { container } = render(
      <>
        {SPATIAL_ROOM_CUES.map(({ id, glyph: Glyph }) => (
          <Glyph key={id} />
        ))}
      </>,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(12);
    expect(container.querySelectorAll('[data-memory-orb]')).toHaveLength(12);
    expect(container.querySelector('text, image, img, foreignObject, use')).toBeNull();
    expect(container.querySelector('[id]')).toBeNull();
  });

  it.each(['inside', 'behind'] as const)(
    'preserves foreground occlusion when replacing the %s item',
    (id) => {
      const { container } = render(
        <SpatialCueArt
          id={id}
          className="custom-room-cue"
          aria-label="My picture in its room position"
          subject={<path data-custom-picture="" d="M2 2h20v20H2Z" fill="#e88a91" />}
        />,
      );
      const svg = container.querySelector('svg')!;
      const layers = Array.from(svg.children);
      expect(layers.map((layer) => layer.getAttribute('data-spatial-layer'))).toEqual([
        'back',
        'subject',
        'front',
      ]);
      expect(layers[1]?.querySelector('[data-custom-picture]')).toBeTruthy();
      expect(layers[1]?.firstElementChild?.getAttribute('transform')).toContain('scale(');
      expect(layers[2]?.children.length).toBeGreaterThan(0);
      expect(svg.querySelector('[data-memory-orb]')).toBeNull();
      expect(svg.getAttribute('class')).toBe('custom-room-cue');
      expect(svg.getAttribute('aria-label')).toBe('My picture in its room position');
      expect(svg.querySelector('foreignObject')).toBeNull();
    },
  );

  it('keeps the injectable default identical to the standalone cue drawing', () => {
    for (const cue of SPATIAL_ROOM_CUES) {
      const { container } = render(<SpatialCueArt id={cue.id} />);
      expect(container.querySelectorAll('[data-memory-orb]')).toHaveLength(1);
      const orb = container.querySelector('[data-memory-orb]')!;
      expect(Number(orb.getAttribute('cx'))).toBe(
        cue.subjectPosition.x + cue.subjectPosition.size / 2,
      );
      expect(Number(orb.getAttribute('cy'))).toBe(
        cue.subjectPosition.y + cue.subjectPosition.size / 2,
      );
    }
  });

  it('makes distance visible through scale and floor depth', () => {
    const near = SPATIAL_ROOM_CUES.find((cue) => cue.id === 'near')!;
    const far = SPATIAL_ROOM_CUES.find((cue) => cue.id === 'far')!;
    expect(near.subjectPosition.size).toBeGreaterThan(far.subjectPosition.size * 2);
    expect(near.subjectPosition.y).toBeGreaterThan(far.subjectPosition.y);
  });
});

describe('room daylight cues', () => {
  it('keeps the four named phases and their default clock values stable', () => {
    expect(ROOM_TIME_CUES.map(({ id, time }) => [id, time])).toEqual([
      ['dawn', '06:00'],
      ['noon', '12:00'],
      ['dusk', '18:00'],
      ['night', '00:00'],
    ]);
  });

  it('shows a high noon sun, low dawn and dusk suns, and a moon at night', () => {
    const sunHeights: number[] = [];
    for (const cue of ROOM_TIME_CUES) {
      const Glyph = cue.glyph;
      const { container } = render(<Glyph />);
      expect(container.querySelector('text, image, foreignObject')).toBeNull();
      const sun = container.querySelector('[data-time-part="sun"]');
      if (cue.id === 'night') {
        expect(sun).toBeNull();
        expect(container.querySelector('[data-time-part="moon"]')).toBeTruthy();
        expect(container.querySelector('[data-time-part="shadow"]')).toBeNull();
      } else {
        expect(sun).toBeTruthy();
        sunHeights.push(Number(sun?.getAttribute('cy')));
        const shadow = container.querySelector('[data-time-part="shadow"]');
        expect(shadow?.tagName).toBe(cue.id === 'noon' ? 'ellipse' : 'path');
      }
    }
    expect(sunHeights[1]).toBeLessThan(sunHeights[0]!);
    expect(sunHeights[1]).toBeLessThan(sunHeights[2]!);
  });
});

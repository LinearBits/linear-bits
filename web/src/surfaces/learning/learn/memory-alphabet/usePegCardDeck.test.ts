import { describe, expect, it } from 'vitest';
import {
  clampDeckIndex,
  deckCardPose,
  deckOffset,
  deckStepFromDrag,
  deckVelocity,
  resistedDrag,
} from './usePegCardDeck';

describe('peg card deck', () => {
  it('keeps the front card at offset zero and peeks neighbours to each side', () => {
    expect(clampDeckIndex(8, 10)).toBe(8);
    expect(clampDeckIndex(-2, 10)).toBe(0);
    expect(clampDeckIndex(40, 10)).toBe(9);
    expect(deckOffset(4, 4, 10)).toBe(0);
    expect(deckOffset(6, 4, 10)).toBe(2);
    expect(deckOffset(2, 4, 10)).toBe(-2);
  });

  it('commits a drag past the threshold or a short flick, and springs back otherwise', () => {
    expect(deckStepFromDrag(-80, 0, 1)).toBe(1);
    expect(deckStepFromDrag(80, 0, 1)).toBe(-1);
    expect(deckStepFromDrag(-80, 0, -1)).toBe(-1);
    expect(deckStepFromDrag(-30, 0, 1)).toBe(0);
    expect(deckStepFromDrag(-30, -0.6, 1)).toBe(1);
    expect(deckStepFromDrag(-10, -0.8, 1)).toBe(0);
  });

  it('resists a pull past either end of the deck', () => {
    expect(resistedDrag(100, false, true)).toBe(30);
    expect(resistedDrag(-100, true, false)).toBe(-30);
    expect(resistedDrag(-100, true, true)).toBe(-100);
  });

  it('measures flick velocity from the last two samples', () => {
    expect(deckVelocity([])).toBe(0);
    expect(deckVelocity([{ x: 40, t: 10 }])).toBe(0);
    expect(
      deckVelocity([
        { x: 0, t: 0 },
        { x: -40, t: 80 },
      ]),
    ).toBe(-0.5);
  });

  it('tips the front plate with the hand and lifts the incoming neighbour', () => {
    const front = deckCardPose(0, 1, -75);
    const next = deckCardPose(1, 1, -75);
    const rest = deckCardPose(1, 1, 0);
    expect(Number(front['--deck-x'])).toBe(-75);
    expect(Number(front['--deck-tilt'])).toBeGreaterThan(0);
    expect(Number(next['--deck-scale'])).toBeGreaterThan(Number(rest['--deck-scale']));
    expect(front.pointerEvents).toBeUndefined();
    expect(next.pointerEvents).toBe('none');
    expect(rest.pointerEvents).toBe('none');
  });
});

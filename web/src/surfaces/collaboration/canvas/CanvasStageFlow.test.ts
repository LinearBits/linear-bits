import { describe, expect, it } from 'vitest';
import { canvasNodesDraggable } from './CanvasStageFlow';

describe('canvasNodesDraggable', () => {
  const editable = { lock: false, canModifyCanvas: true, docked: false };

  it('lets Select drag panels and gives every Hand drag to the pan', () => {
    expect(canvasNodesDraggable({ ...editable, hand: false })).toBe(true);
    expect(canvasNodesDraggable({ ...editable, hand: true })).toBe(false);
  });

  it('keeps locked, read-only, and docked boards still in either tool', () => {
    expect(canvasNodesDraggable({ ...editable, lock: true, hand: false })).toBe(false);
    expect(canvasNodesDraggable({ ...editable, canModifyCanvas: false, hand: false })).toBe(false);
    expect(canvasNodesDraggable({ ...editable, docked: true, hand: false })).toBe(false);
  });
});

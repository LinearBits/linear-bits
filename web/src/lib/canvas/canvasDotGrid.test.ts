import { describe, expect, it } from 'vitest';
import { BackgroundVariant } from '@xyflow/react';
import { CANVAS_DOT_GRID } from './canvasDotGrid';

describe('CANVAS_DOT_GRID', () => {
  it('uses a subtle dot variant with consistent spacing', () => {
    expect(CANVAS_DOT_GRID).toEqual({
      variant: BackgroundVariant.Dots,
      gap: 20,
      size: 1,
    });
  });
});

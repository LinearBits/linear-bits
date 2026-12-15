/** @vitest-environment happy-dom */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { IdeaBoardSelectionBox } from './IdeaBoardSelectionBox';

describe('IdeaBoardSelectionBox', () => {
  it('keeps its bar one size at any zoom, hung above the selection', () => {
    render(
      <IdeaBoardSelectionBox
        bounds={{ x: 100, y: 200, width: 300, height: 120 }}
        cardCount={2}
        sectionCount={0}
        canEdit
        moving={false}
        onResize={vi.fn()}
        onGroup={vi.fn()}
        onLayout={vi.fn()}
        onSpread={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        arrangeMenu={null}
      />,
    );
    const bar = screen.getByRole('toolbar', { name: 'Selection tools' });
    // Placed by left/top: a transform would be scaled by the counter-zoom below.
    expect(bar.style.left).toBe('250px');
    expect(bar.style.top).toBe('186px');
    expect(bar.style.transform).toBe('');
    const here = dirname(fileURLToPath(import.meta.url));
    const css = readFileSync(join(here, 'idea-board.css'), 'utf8');
    const rule = css.slice(css.indexOf('\n.idea-board__selection-bar {\n  translate'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain('scale: calc(1 / var(--idea-zoom, 1))');
  });

  it('does not offer card grouping or layout for a selection of section frames', () => {
    render(
      <IdeaBoardSelectionBox
        bounds={{ x: 0, y: 0, width: 500, height: 300 }}
        cardCount={0}
        sectionCount={2}
        canEdit
        moving={false}
        onResize={vi.fn()}
        onGroup={vi.fn()}
        onLayout={vi.fn()}
        onSpread={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        arrangeMenu={null}
      />,
    );
    expect((screen.getByRole('button', { name: /Group/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (
        screen.getByRole('button', {
          name: 'Auto-layout selection left to right',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Delete selection' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('offers resize handles only when the group may be resized (full-size cards)', () => {
    const box = (resizable: boolean) =>
      render(
        <IdeaBoardSelectionBox
          bounds={{ x: 0, y: 0, width: 500, height: 300 }}
          cardCount={3}
          sectionCount={0}
          canEdit
          resizable={resizable}
          moving={false}
          onResize={vi.fn()}
          onGroup={vi.fn()}
          onLayout={vi.fn()}
          onSpread={vi.fn()}
          onDuplicate={vi.fn()}
          onDelete={vi.fn()}
          arrangeMenu={null}
        />,
      ).container;
    expect(box(true).querySelectorAll('.idea-board__selection-handle')).toHaveLength(8);
    expect(box(false).querySelectorAll('.idea-board__selection-handle')).toHaveLength(0);
  });
});

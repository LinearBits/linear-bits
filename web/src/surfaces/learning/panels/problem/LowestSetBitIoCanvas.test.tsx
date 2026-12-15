/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  LowestSetBitIoCanvas,
  bitCells,
  lowestSetBit,
  lowestSetBitIndex,
  showLowestSetBitGuide,
} from './LowestSetBitIoCanvas';

describe('lowestSetBit', () => {
  it('isolates the rightmost set bit', () => {
    expect(lowestSetBit(1)).toBe(1);
    expect(lowestSetBit(3)).toBe(1);
    expect(lowestSetBit(6)).toBe(2);
    expect(lowestSetBit(12)).toBe(4);
    expect(lowestSetBit(40)).toBe(8);
  });
});

describe('bitCells / lowestSetBitIndex', () => {
  it('builds MSB→LSB rails and finds the pivot index', () => {
    expect(bitCells(6, 4)).toEqual([0, 1, 1, 0]);
    expect(lowestSetBitIndex(6)).toBe(1);
    expect(lowestSetBitIndex(12)).toBe(2);
    expect(lowestSetBitIndex(0)).toBe(-1);
  });
});

describe('showLowestSetBitGuide', () => {
  it('resolves XOR + math pattern labels', () => {
    expect(showLowestSetBitGuide('XOR + math')).toBe(true);
    expect(showLowestSetBitGuide(undefined, ['xor', 'math'])).toBe(true);
    expect(showLowestSetBitGuide('Two pointers', ['array'])).toBe(false);
  });
});

describe('LowestSetBitIoCanvas', () => {
  it('renders two bit nodes with rails', () => {
    render(<LowestSetBitIoCanvas />);

    const guide = screen.getByLabelText(/lowest set bit x and/i);
    expect(guide.querySelectorAll('.lowest-bit-node')).toHaveLength(2);
    expect(guide.querySelectorAll('.lowest-bit-rail')).toHaveLength(3);
    expect(screen.getByText('x')).toBeTruthy();
    expect(screen.getByText('−x')).toBeTruthy();
    expect(screen.getByText(/lowest bit/i)).toBeTruthy();

    const input = document.querySelector('.lowest-bit-node--in');
    expect(input).toBeTruthy();
    const inputValues = input?.querySelectorAll('.lowest-bit-node__value');
    expect(inputValues?.[0]?.textContent).toBe('6');
    expect(inputValues?.[1]?.textContent).toBe('-6');
    expect(input?.querySelectorAll('.lowest-bit-rail')).toHaveLength(2);
  });

  it('updates the output node when a sample is selected', () => {
    render(<LowestSetBitIoCanvas />);

    const radios = screen.getAllByRole('radio');
    const twelve = radios.find((radio) => radio.closest('label')?.textContent?.includes('12'));
    expect(twelve).toBeTruthy();
    fireEvent.click(twelve!);

    const stage = screen.getByLabelText(/nested canvas/i);
    expect(stage.getAttribute('data-x')).toBe('12');
    expect(stage.getAttribute('data-neg-x')).toBe('-12');
    expect(stage.getAttribute('data-out')).toBe('4');

    const input = document.querySelector('.lowest-bit-node--in');
    expect(input).toBeTruthy();
    const inputValues = input?.querySelectorAll('.lowest-bit-node__value');
    expect(inputValues?.[0]?.textContent).toBe('12');
    expect(inputValues?.[1]?.textContent).toBe('-12');

    const output = document.querySelector('.lowest-bit-node--out');
    expect(output).toBeTruthy();
    expect(within(output as HTMLElement).getByText('4')).toBeTruthy();
    expect(within(output as HTMLElement).getByText(/keep/i)).toBeTruthy();
    expect(output?.querySelectorAll('.lowest-bit-cell--keep')).toHaveLength(1);
  });
});

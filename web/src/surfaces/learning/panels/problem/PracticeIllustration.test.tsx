/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import java from '@linearbits/course-java';
import go from '@linearbits/course-go';
import math from '@linearbits/course-math';
import python from '@linearbits/course-python';
import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { ProblemIllustration } from './ProblemIllustration';
import { practiceExampleFor } from './illustrations/practiceExamples';

describe('Language practice illustrations', () => {
  const exercises = [go, java, math, python].flatMap((pack) => pack.problems ?? []);
  it.each(exercises)('shows the sample result for $meta.id', ({ meta, study }) => {
    const sample = study?.brief?.example;
    const example = practiceExampleFor(meta.id);
    expect(example?.result).toBe(sample?.stdout.trim());
    const { container } = render(
      <ProblemIllustration item={{ ...meta, kind: 'problem' } as Item} input={sample} />,
    );
    const image = screen.getByRole('img', { name: (name) => name.startsWith(meta.title) });
    expect(image.classList.contains('practice-example')).toBe(true);
    expect(image.lastElementChild?.textContent).toBe(
      example?.display ?? sample?.stdout.trim().replaceAll('\n', '  ·  '),
    );
    for (const row of example?.rows ?? []) {
      for (const index of [...row.focus, ...row.muted]) {
        expect(row.values[index]).toBeDefined();
      }
    }
    expect(image.querySelector('path, polyline, circle, rect')).toBeTruthy();
    expect(container.textContent).not.toContain('undefined');
  });

  it('connects the three matching pairs in the serial, from the outside in', () => {
    const item = { id: 'ext-java-mirror-serial', title: 'Mirror the Serial' } as Item;
    const { container } = render(<ProblemIllustration item={item} input={undefined} />);
    const letters = Array.from(container.querySelectorAll('g > text.value')).map(
      (node) => node.textContent,
    );
    expect(letters).toEqual(['A', 'B', 'C', 'C', 'B', 'A', 'YES']);
    expect(container.querySelectorAll('path')).toHaveLength(3);
  });
});

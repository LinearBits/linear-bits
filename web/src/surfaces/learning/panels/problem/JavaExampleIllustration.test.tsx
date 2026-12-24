/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import java from '@linearbits/course-java';
import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { ProblemIllustration } from './ProblemIllustration';
import { javaExampleFor } from './illustrations/javaExamples';

describe('Java practice illustrations', () => {
  it.each(java.problems ?? [])('shows the sample result for $meta.id', ({ meta, study }) => {
    const sample = study?.brief?.example;
    const example = javaExampleFor(meta.id);
    expect(example?.result).toBe(sample?.stdout.trim());
    const { container } = render(
      <ProblemIllustration item={{ ...meta, kind: 'problem' } as Item} input={sample} />,
    );
    expect(
      screen.getByRole('img', { name: new RegExp(meta.title) }).classList.contains('java-example'),
    ).toBe(true);
    expect(container.querySelector('rect, circle')).toBeTruthy();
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

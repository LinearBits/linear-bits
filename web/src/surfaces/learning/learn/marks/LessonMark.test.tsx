/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  isLessonKind,
  isProblemKind,
  KindMark,
  LessonMark,
  LessonName,
  ProblemMark,
  ProblemName,
} from './LessonMark';

describe('LessonMark', () => {
  it('renders a decorative L monogram', () => {
    render(<LessonMark />);
    const mark = screen.getByTestId('lesson-mark');
    expect(mark.tagName).toBe('svg');
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(mark.querySelector('.lesson-mark__disc')).toBeTruthy();
    expect(mark.querySelector('.lesson-mark__letter')).toBeTruthy();
  });

  it('places the monogram before a lesson name', () => {
    const { container } = render(<LessonName>Zero values</LessonName>);
    expect(container.querySelector('.lesson-name')?.textContent).toBe('Zero values');
    expect(container.querySelector('[data-testid="lesson-mark"]')).toBeTruthy();
  });

  it('treats catalog readings as lessons', () => {
    expect(isLessonKind('reading')).toBe(true);
    expect(isLessonKind('problem')).toBe(false);
    expect(isLessonKind('quiz')).toBe(false);
    expect(isLessonKind(undefined)).toBe(false);
  });
});

describe('ProblemMark', () => {
  it('renders a decorative P monogram', () => {
    render(<ProblemMark />);
    const mark = screen.getByTestId('problem-mark');
    expect(mark.tagName).toBe('svg');
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.querySelector('.problem-mark__disc')).toBeTruthy();
    expect(mark.querySelector('.problem-mark__letter')).toBeTruthy();
  });

  it('places the monogram before a problem name', () => {
    const { container } = render(<ProblemName>Two Sum</ProblemName>);
    expect(container.querySelector('.problem-name')?.textContent).toBe('Two Sum');
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeTruthy();
  });

  it('treats catalog problems as problems', () => {
    expect(isProblemKind('problem')).toBe(true);
    expect(isProblemKind('reading')).toBe(false);
    expect(isProblemKind('quiz')).toBe(false);
    expect(isProblemKind(undefined)).toBe(false);
  });

  it('picks the matching kind mark', () => {
    const { rerender, container } = render(<KindMark kind="reading" />);
    expect(container.querySelector('[data-testid="lesson-mark"]')).toBeTruthy();
    rerender(<KindMark kind="problem" />);
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeTruthy();
    rerender(<KindMark kind="quiz" />);
    expect(container.querySelector('[data-testid="lesson-mark"]')).toBeNull();
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeNull();
  });
});

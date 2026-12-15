/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BucketGameProvider } from '../BucketGameProvider';
import { BucketBoard } from './BucketBoard';

describe('BucketBoard with Stepper', () => {
  it('renders the multi-operation stepper in the operation header', () => {
    render(
      <BucketGameProvider>
        <BucketBoard />
      </BucketGameProvider>,
    );

    expect(screen.getByRole('toolbar', { name: 'Step navigation and history' })).toBeTruthy();
    const dots = screen.getByRole('tablist', { name: 'Step phases' });
    expect(dots).toBeTruthy();
    expect(dots.querySelectorAll('button').length).toBeGreaterThan(0);
  });

  it('releases a clicked bucket so the next Enter reaches the game, not the bucket', () => {
    render(
      <BucketGameProvider>
        <BucketBoard />
      </BucketGameProvider>,
    );

    const bucket = screen.getByRole('button', { name: 'Choose bucket 0' });
    bucket.focus();
    fireEvent.click(bucket, { detail: 1 });
    expect(document.activeElement).not.toBe(bucket);
  });
});

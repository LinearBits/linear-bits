// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StudioStatusBar } from './StudioStatusBar';

describe('StudioStatusBar', () => {
  it('names the Library gallery, not the retired Learning Studio brand', () => {
    render(<StudioStatusBar />);

    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.queryByText('Learning Studio')).toBeNull();
  });
});

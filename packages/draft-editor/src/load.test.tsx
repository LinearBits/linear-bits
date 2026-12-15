/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DraftNotesEditor, draftRawFromPlain } from './index';

describe('draft editor module', () => {
  it('loads and shows the plain text inside the rich editor', () => {
    render(<DraftNotesEditor value={draftRawFromPlain('hello from draft')} onChange={() => {}} />);
    expect(screen.getByRole('group', { name: 'Rich text editor' })).toBeTruthy();
    expect(screen.getByText('hello from draft')).toBeTruthy();
  });
});

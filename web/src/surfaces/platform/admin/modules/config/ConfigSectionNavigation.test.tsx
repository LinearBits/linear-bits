// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigSectionNavigation } from './ConfigSectionNavigation';

function LocationOutput() {
  const { search, hash } = useLocation();
  return (
    <output aria-label="Site config location">
      {search}
      {hash}
    </output>
  );
}

function setup(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ConfigSectionNavigation canManageConfig={false} canViewFlags={false} />
      <section id="config-panel-banner" tabIndex={-1} aria-label="Banner panel" />
      <section id="config-panel-legal" tabIndex={-1} aria-label="Legal panel" />
      <LocationOutput />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('Site config section navigation', () => {
  it('opens a section from a direct link and jumps to a search match without losing URL state', () => {
    setup('/admin/config?review=1#config-panel-legal');
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Legal panel' }));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Find site settings' }), {
      target: { value: 'banner dismissal' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Announcement banner' }));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Banner panel' }));
    expect(screen.getByLabelText('Site config location').textContent).toBe(
      '?review=1#config-panel-banner',
    );
  });

  it('leaves unauthorized module links out of the navigator', () => {
    setup('/admin/config');
    expect(screen.queryByRole('option', { name: 'Jobs' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Flags' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find site settings' }), {
      target: { value: 'release toggles' },
    });
    expect(screen.getByText('No matching settings.')).toBeTruthy();
  });
});

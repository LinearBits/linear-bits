/** @vitest-environment happy-dom */
import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AppContextIdentitySlot, AppContextSectionsSlot } from './AppContextSlot';

vi.mock('@/hooks/useExtensionViewerAccess', () => ({
  useExtensionViewerAccess: () => ({
    viewer: { signedIn: false, staff: false, adminTier: false, jobs: false },
    isFlagEnabled: () => true,
  }),
}));

vi.mock('@erp/shell/ErpShellEntry', () => ({
  AppContextIdentityEntry: undefined,
  AppContextSectionsEntry: undefined,
}));

it('keeps the page label when the ERP revision lacks app navigation', async () => {
  await act(async () => {
    render(
      <>
        <AppContextIdentitySlot fallbackLabel="Course map" />
        <AppContextSectionsSlot />
      </>,
    );
  });

  expect(screen.getByText('Course map').title).toBe('Course map');
  expect(screen.queryByRole('navigation')).toBeNull();
});

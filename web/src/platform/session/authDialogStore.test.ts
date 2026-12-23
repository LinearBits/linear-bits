// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import {
  closeAuthDialog,
  isAuthDialogOpen,
  openAuthDialog,
  resetAuthDialogForTests,
} from './authDialogStore';

afterEach(resetAuthDialogForTests);

it('does not let a late close from one request shut the next dialog', () => {
  const first = openAuthDialog({ source: 'first' })!;
  closeAuthDialog({ signedIn: false }, first);
  const second = openAuthDialog({ source: 'second' })!;
  expect(second).not.toBe(first);
  closeAuthDialog({ signedIn: false }, first);
  expect(isAuthDialogOpen()).toBe(true);
});

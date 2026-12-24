/**
 * @vitest-environment happy-dom
 */
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { InterfacePartsCatalog, PART_GROUPS } from './InterfacePartsCatalog';

const COMPONENTS = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../../packages/design/src/ui',
);

afterEach(() => cleanup());

describe('Interface parts catalog', () => {
  it('has an entry for every shared component file, and none for a file that is gone', () => {
    const files = readdirSync(COMPONENTS)
      .filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
      .map((file) => file.replace(/\.tsx$/, ''))
      .sort();
    const listed = PART_GROUPS.flatMap((group) => group.parts.flatMap((part) => part.files));
    expect([...new Set(listed)].sort()).toEqual(files);
  });

  it('shows every part without taking over the page', () => {
    render(<InterfacePartsCatalog />);
    for (const { parts } of PART_GROUPS) {
      for (const { name } of parts) {
        expect(screen.getByText(name, { selector: 'h3' })).toBeTruthy();
      }
    }
    expect(
      document.querySelector('main, h1, [aria-modal="true"], [role="dialog"], [role="alert"]'),
    ).toBeNull();
  });
});

/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ToolbarGroup } from './ToolbarGroup';

it('names a titled toolbar group as a group, and leaves an untitled one generic', () => {
  const { container } = render(
    <>
      <ToolbarGroup title="Recall editor controls">
        <button tabIndex={0} type="button">
          Blind
        </button>
      </ToolbarGroup>
      <ToolbarGroup>
        <button tabIndex={0} type="button">
          Plain
        </button>
      </ToolbarGroup>
    </>,
  );
  expect(screen.getByRole('group', { name: 'Recall editor controls' })).toBeTruthy();
  expect(container.querySelectorAll('[role="group"]')).toHaveLength(1);
});

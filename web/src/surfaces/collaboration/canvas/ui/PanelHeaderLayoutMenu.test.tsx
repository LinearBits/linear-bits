// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PanelHeaderLayoutMenu } from './PanelHeaderLayoutMenu';

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({ getNode: () => undefined, getNodes: () => [], setNodes: vi.fn() }),
  useStore: (selector: (s: { nodes: never[] }) => unknown) => selector({ nodes: [] }),
}));

afterEach(cleanup);

describe('PanelHeaderLayoutMenu', () => {
  it('closes on Escape and on a pointerdown outside the menu', () => {
    render(<PanelHeaderLayoutMenu hostId="host-1" />);
    const trigger = screen.getByRole('button', { name: 'Layout slots' });

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Layout slots' })).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Layout slots' })).toBeNull();

    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Layout slots' });
    fireEvent.pointerDown(dialog);
    expect(screen.queryByRole('dialog', { name: 'Layout slots' })).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Layout slots' })).toBeNull();
  });
});

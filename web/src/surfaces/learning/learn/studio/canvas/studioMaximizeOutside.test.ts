/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import {
  shouldRestoreMaximizedOnOutside,
  STUDIO_WORKSPACE_PANEL_ID,
} from './studioMaximizeOutside';

function mountWorkspaceFixture() {
  const root = document.createElement('div');
  const node = document.createElement('div');
  node.className = 'react-flow__node';
  node.setAttribute('data-id', STUDIO_WORKSPACE_PANEL_ID);
  const inner = document.createElement('button');
  inner.textContent = 'type';
  node.appendChild(inner);

  const outside = document.createElement('aside');
  outside.textContent = 'dock';

  const portal = document.createElement('div');
  portal.setAttribute('data-radix-popper-content-wrapper', '');
  const menuItem = document.createElement('div');
  menuItem.setAttribute('role', 'menuitem');
  portal.appendChild(menuItem);

  root.append(node, outside, portal);
  document.body.appendChild(root);
  return { root, inner, outside, menuItem };
}

describe('shouldRestoreMaximizedOnOutside', () => {
  it('keeps maximize for clicks inside the workspace node', () => {
    const { root, inner } = mountWorkspaceFixture();
    expect(shouldRestoreMaximizedOnOutside(inner, STUDIO_WORKSPACE_PANEL_ID, root)).toBe(false);
    root.remove();
  });

  it('restores for clicks outside the workspace node', () => {
    const { root, outside } = mountWorkspaceFixture();
    expect(shouldRestoreMaximizedOnOutside(outside, STUDIO_WORKSPACE_PANEL_ID, root)).toBe(true);
    root.remove();
  });

  it('keeps maximize for portaled overlay targets', () => {
    const { root, menuItem } = mountWorkspaceFixture();
    expect(shouldRestoreMaximizedOnOutside(menuItem, STUDIO_WORKSPACE_PANEL_ID, root)).toBe(false);
    root.remove();
  });

  it('restores when the target is not an Element', () => {
    expect(shouldRestoreMaximizedOnOutside(null)).toBe(true);
  });
});

import { fireEvent, within } from '@testing-library/react';

const ITEM_ROLES = ['menuitem', 'menuitemcheckbox', 'menuitemradio'] as const;

/**
 * A board menu item by name, opening the folded group that holds it: longer
 * secondary groups (Build out, Session, Team, Share…) fold behind one row.
 */
export function menuItem(menu: HTMLElement, name: string | RegExp): HTMLElement {
  const find = () =>
    ITEM_ROLES.map((role) => within(menu).queryByRole(role, { name })).find(Boolean) ?? null;
  let item = find();
  for (const row of within(menu).queryAllByRole('menuitem', { expanded: false })) {
    if (item) break;
    fireEvent.click(row);
    item = find();
  }
  return item ?? within(menu).getByRole('menuitem', { name });
}

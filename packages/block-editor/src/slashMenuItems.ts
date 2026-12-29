import { blockRegistry, type BlockPlugin } from './blockRegistry';

export type SlashMenuItem = {
  type: string;
  label: string;
  desc: string;
  icon: any;
  category: string;
  props?: any;
  isCommand?: boolean | undefined;
  run?: ((ctx: any) => void) | undefined;
  /** Carried from the plugin so insertion can seed default data. */
  createInitialData?: (() => Record<string, any>) | undefined;
  kind?: BlockPlugin['kind'] | undefined;
};

export const getMenuCategories = (
  scope?: string,
  allowedTypes?: readonly string[],
): { label: string; items: SlashMenuItem[] }[] => {
  const categoriesMap = new Map<string, SlashMenuItem[]>();

  // Add Blocks
  for (const block of blockRegistry.getAll()) {
    if (block.scope && block.scope !== scope) continue;
    if (block.offered === false) continue;
    if (allowedTypes && !allowedTypes.includes(block.type)) continue;
    const cat = block.category || 'Basic';
    if (!categoriesMap.has(cat)) categoriesMap.set(cat, []);
    categoriesMap.get(cat)!.push({
      type: block.type,
      label: block.label,
      desc: block.desc,
      icon: block.icon,
      category: cat,
      props: block.props,
      isCommand: false,
      createInitialData: block.createInitialData,
      kind: block.kind,
    });
  }

  // Preserve order
  const orderedLabels = [
    'Article',
    'Basic',
    'Lists',
    'Media',
    'Formatting',
    'Code & Technical',
    'Data & Layout',
    'Interactive',
    'Embeds',
    'Social & Team',
    'Commands',
  ];

  for (const label of categoriesMap.keys()) {
    if (!orderedLabels.includes(label)) orderedLabels.push(label);
  }

  return orderedLabels
    .map((label) => ({
      label,
      items: categoriesMap.get(label) || [],
    }))
    .filter((cat) => cat.items.length > 0);
};

export const getFilteredMenuItems = (
  filter: string,
  scope?: string,
  allowedTypes?: readonly string[],
): SlashMenuItem[] => {
  const allItems = getMenuCategories(scope, allowedTypes).flatMap((cat) => cat.items);
  if (!filter) return allItems;
  return allItems.filter((item) => item.label.toLowerCase().includes(filter.toLowerCase()));
};

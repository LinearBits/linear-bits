import React from 'react';

export interface BlockPlugin {
  type: string;
  label: string;
  desc: string;
  icon: React.ComponentType<any>;
  category: string;
  Renderer?: React.ComponentType<any>;
  props?: Record<string, any>;
  createInitialData?: () => Record<string, any>;
  /** Markdown shortcut(s) that auto-convert to this block type on Space */
  markdownShortcut?: string | string[];
  /** Whether this type appears in the "Turn into" block menu (default: true) */
  canTurnInto?: boolean;
  /**
   * false: not offered for new blocks (slash menu, "Turn into") until it works;
   * blocks already saved as this type still render.
   */
  offered?: boolean;
  /** Offered only by editors opened with this scope (e.g. 'article'); unscoped plugins appear everywhere. */
  scope?: string;
  /** The props "Duplicate block" gives the copy: drop what must stay unique to the original. */
  duplicateProps?: (props: Record<string, unknown>) => Record<string, unknown>;
  kind?: 'native';
}

const DEV = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);

class BlockRegistryImpl {
  private plugins = new Map<string, BlockPlugin>();

  constructor() {
    // Core blocks are registered via extension
  }

  register(plugin: BlockPlugin) {
    if (DEV) {
      // Validate required fields to surface mistakes early
      if (!plugin.type)
        console.error('[BlockRegistry] Plugin is missing required field: type', plugin);
      if (!plugin.label)
        console.error('[BlockRegistry] Plugin is missing required field: label', plugin);
      if (!plugin.icon)
        console.error('[BlockRegistry] Plugin is missing required field: icon', plugin);
    }

    if (this.plugins.has(plugin.type)) {
      if (DEV) {
        console.warn(
          `[BlockRegistry] Overwriting block type: ${plugin.type}. ` +
            'This may indicate duplicate registration.',
          new Error().stack,
        );
      }
    }

    const withKind: BlockPlugin = { kind: 'native', ...plugin };
    const registered = DEV ? (Object.freeze({ ...withKind }) as BlockPlugin) : withKind;
    this.plugins.set(plugin.type, registered);
    return {
      // A later registration of the type (an override, a hot reload) stays.
      dispose: () => {
        if (this.plugins.get(plugin.type) === registered) this.plugins.delete(plugin.type);
      },
    };
  }

  get(type: string): BlockPlugin | undefined {
    return this.plugins.get(type);
  }

  getAll(): BlockPlugin[] {
    return [...this.plugins.values()];
  }

  getCategories(): { label: string; items: BlockPlugin[] }[] {
    const categoriesMap = new Map<string, BlockPlugin[]>();

    // Maintain a consistent category order
    const orderedLabels = [
      'Basic',
      'Lists',
      'Media',
      'Formatting',
      'Code & Technical',
      'Data & Layout',
      'Interactive',
      'Embeds',
      'Social & Team',
    ];

    for (const plugin of this.plugins.values()) {
      const cat = plugin.category || 'Basic';
      if (!categoriesMap.has(cat)) {
        categoriesMap.set(cat, []);
      }
      categoriesMap.get(cat)!.push(plugin);
    }

    return orderedLabels
      .map((label) => ({
        label,
        items: categoriesMap.get(label) || [],
      }))
      .filter((cat) => cat.items.length > 0);
  }
}

export const blockRegistry = new BlockRegistryImpl();

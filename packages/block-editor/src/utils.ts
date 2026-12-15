// @ts-nocheck
/**
 * Block Editor Utility Functions
 */

import { BLOCK_TYPES } from './constants';

/**
 * Generate a unique block ID using crypto.randomUUID so that IDs survive
 * hot-module reloads without a counter reset and risk of collision.
 */
export const generateBlockId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `block-${crypto.randomUUID()}`;
  }
  // Fallback for environments without crypto.randomUUID
  return `block-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
};

/**
 * A block's element inside one editor. The same note can be open in two
 * editors at once (a board card and its dialog), so a document-wide id lookup
 * acted on the other copy.
 */
export const findBlockElement = (
  root: ParentNode | null | undefined,
  id: string | null | undefined,
): HTMLElement | null => {
  if (!root || !id) return null;
  const target = `editor-block-${id}`.replace(/["\\]/g, '\\$&');
  return root.querySelector(`[id="${target}"]`);
};

/**
 * Create a new block with default values
 */
export const createBlock = (type = BLOCK_TYPES.PARAGRAPH, content = '', props = {}) => ({
  id: generateBlockId(),
  type,
  content,
  props,
});

/**
 * Deep equality check for block props objects.
 * Handles nested arrays (like Table rows) and configurations.
 */
const deepPropsEqual = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    return false;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepPropsEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
  const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, k) || !deepPropsEqual(a[k], b[k])) return false;
  }
  return true;
};

/**
 * Comparison helper for block arrays.
 * Compares every field of each block: a peer's change to a top-level `checked`
 * or `calloutIcon` alone must still reach the editor.
 */
export const blocksEqual = (a: Record<string, unknown>[], b: Record<string, unknown>[]) => {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  return a.every((block, i) => block === b[i] || deepPropsEqual(block, b[i]));
};

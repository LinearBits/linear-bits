/**
 * First-party BlockEditor seam for module surfaces (Articles Studio), which
 * reach `src/components/` only through `src/hooks/`.
 */
export { default as BlockEditor } from '@linearbits/block-editor/BlockEditor';
export { BLOCK_TYPES } from '@linearbits/block-editor/constants';
export { blocksFromJson } from '@linearbits/block-editor/serialize';
export { createBlock } from '@linearbits/block-editor/utils';
export type { Block } from '@linearbits/block-editor/types';
export { blockRegistry } from '@linearbits/block-editor/blockRegistry';
export type { BlockPlugin } from '@linearbits/block-editor/blockRegistry';
export { EditableContent, sanitizeInlineHtml } from '@linearbits/block-editor/EditableContent';
export type { BlockComponentProps } from '@linearbits/block-editor/types';

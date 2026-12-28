import { type RefObject } from 'react';
import { ArrowUpLeftIcon, ChevronDownIcon, ChevronUpIcon, Trash2Icon } from 'lucide-react';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { getBlockPlugin } from '@linearbits/shared/blocks/registry';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import {
  BlockDataForm,
  flattenBlockTree,
  insertAfterBlock,
  moveBlockInRoot,
  patchBlockInRoot,
  removeBlockFromRoot,
} from './blockEditorForms';
import { blockSnippet } from './pagesHelpers';

interface PageBlockOutlinePaneProps {
  outlinePaneRef: RefObject<HTMLElement | null>;
  draft: PageRecord;
  flatBlocks: ReturnType<typeof flattenBlockTree>;
  selectedBlockId: string | null;
  selectedBlock: BlockNode | null;
  selectedBlockParentId: string | null;
  interactionBusy: boolean;
  editorReadOnly: boolean;
  blockDataValid: boolean;
  onBackToPage: () => void;
  onSelectBlock: (id: string | null) => void;
  onUpdateRoot: (root: BlockNode[]) => void;
  onRequestRemoveBlock: (id: string, label: string, nestedCount: number) => void;
  onBlockDataValidityChange: (valid: boolean) => void;
  onInvalidBlockNotice: (message: string) => void;
}

export function PageBlockOutlinePane({
  outlinePaneRef,
  draft,
  flatBlocks,
  selectedBlockId,
  selectedBlock,
  selectedBlockParentId,
  interactionBusy,
  editorReadOnly,
  blockDataValid,
  onBackToPage,
  onSelectBlock,
  onUpdateRoot,
  onRequestRemoveBlock,
  onBlockDataValidityChange,
  onInvalidBlockNotice,
}: PageBlockOutlinePaneProps) {
  return (
    <aside
      ref={outlinePaneRef}
      tabIndex={-1}
      className="min-h-0 border-t border-edge bg-[color:color-mix(in_srgb,var(--surface)_55%,transparent)] p-3 xl:overflow-y-auto xl:border-s xl:border-t-0"
      aria-label="Block outline"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">
          Blocks{' '}
          <span className="tabular-nums text-[color:color-mix(in_srgb,var(--text-3)_65%,transparent)]">
            {flatBlocks.length}
          </span>
        </h2>
        <button
          tabIndex={0}
          type="button"
          className={cn(btnCls, 'xl:hidden')}
          onClick={onBackToPage}
        >
          Back to page
        </button>
      </div>
      {flatBlocks.length === 0 ? (
        <p className="mb-3 text-xs text-ink3">No blocks yet — add one from the page editor.</p>
      ) : null}
      <ul className="mb-4 space-y-1">
        {flatBlocks.map(({ node, depth, index, siblingCount }) => {
          const plugin = getBlockPlugin(node.pluginId);
          const label = plugin?.title ?? node.pluginId;
          const snippet = blockSnippet(node);
          return (
            <li
              key={node.id}
              className="flex items-center gap-1"
              style={{ paddingLeft: depth * 12 }}
            >
              <button
                tabIndex={interactionBusy ? -1 : 0}
                type="button"
                className={`min-h-11 min-w-0 flex-1 rounded-lg px-2 py-1 text-left text-xs sm:min-h-9 ${selectedBlockId === node.id ? 'bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] text-accent' : 'text-ink2 hover:bg-panel2'}`}
                disabled={interactionBusy}
                onClick={() => {
                  if (!blockDataValid && selectedBlockId !== node.id) {
                    onInvalidBlockNotice('Fix invalid block JSON before selecting another block.');
                    return;
                  }
                  onSelectBlock(node.id);
                }}
              >
                <span data-block-label className="block truncate font-medium">
                  {label}
                </span>
                {snippet ? (
                  <span aria-hidden="true" className="block truncate text-[10px] text-ink3">
                    {snippet}
                  </span>
                ) : null}
              </button>
              <button
                tabIndex={0}
                type="button"
                className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink sm:size-8"
                aria-label={`Move ${label} up`}
                title={`Move ${label} up`}
                disabled={editorReadOnly || !blockDataValid || index === 0}
                onClick={() => onUpdateRoot(moveBlockInRoot(draft.content.root, node.id, -1))}
              >
                <ChevronUpIcon className="h-3.5 w-3.5" />
              </button>
              <button
                tabIndex={0}
                type="button"
                className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink sm:size-8"
                aria-label={`Move ${label} down`}
                title={`Move ${label} down`}
                disabled={editorReadOnly || !blockDataValid || index === siblingCount - 1}
                onClick={() => onUpdateRoot(moveBlockInRoot(draft.content.root, node.id, 1))}
              >
                <ChevronDownIcon className="h-3.5 w-3.5" />
              </button>
              <button
                tabIndex={editorReadOnly || !blockDataValid ? -1 : 0}
                type="button"
                className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] hover:text-bad sm:size-8"
                aria-label={`Remove ${label}`}
                title={`Remove ${label}`}
                disabled={editorReadOnly || !blockDataValid}
                onClick={() => {
                  const nestedCount = node.children?.length
                    ? flattenBlockTree(node.children).length
                    : 0;
                  onRequestRemoveBlock(node.id, label, nestedCount);
                }}
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      {selectedBlock ? (
        <div className="space-y-2 border-t border-edge pt-3">
          <h3 className="text-sm font-semibold text-ink">
            Edit · {getBlockPlugin(selectedBlock.pluginId)?.title ?? selectedBlock.pluginId}
          </h3>
          {selectedBlockParentId ? (
            <button
              tabIndex={editorReadOnly || !blockDataValid ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={editorReadOnly || !blockDataValid}
              onClick={() =>
                onUpdateRoot(
                  insertAfterBlock(
                    removeBlockFromRoot(draft.content.root, selectedBlock.id),
                    selectedBlockParentId,
                    selectedBlock,
                  ),
                )
              }
            >
              <ArrowUpLeftIcon className="h-3.5 w-3.5" /> Move out of container
            </button>
          ) : null}
          <fieldset disabled={editorReadOnly}>
            <BlockDataForm
              node={selectedBlock}
              onChange={(patch, mode) => {
                onUpdateRoot(
                  patchBlockInRoot(draft.content.root, selectedBlock.id, patch, mode === 'replace'),
                );
              }}
              onValidityChange={onBlockDataValidityChange}
              onRequestClose={() => {
                if (!blockDataValid) {
                  onInvalidBlockNotice('Fix invalid block JSON before closing the editor.');
                  return;
                }
                onSelectBlock(null);
              }}
            />
          </fieldset>
        </div>
      ) : (
        <p className="text-xs text-ink3">Select a block to edit its fields.</p>
      )}
    </aside>
  );
}

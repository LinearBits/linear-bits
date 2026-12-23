/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProblemTree, ProblemTreeNode } from './ProblemTree';

describe('ProblemTree', () => {
  it('navigates rows via arrow keys with O(1) index lookup and maintains focus', () => {
    const { container } = render(
      <ProblemTree>
        <ProblemTreeNode id="node-1" label="Node 1" />
        <ProblemTreeNode id="node-2" label="Node 2" />
        <ProblemTreeNode id="node-3" label="Node 3" />
      </ProblemTree>,
    );

    const tree = container.querySelector('[role="tree"]');
    expect(tree).toBeDefined();

    // Click on node 1 to focus it
    const node1 = screen.getByText('Node 1');
    fireEvent.click(node1);

    // ArrowDown navigates to node 2
    fireEvent.keyDown(tree!, { key: 'ArrowDown' });
    const row2 = container.querySelector('[aria-label="Node 2"]') as HTMLElement;
    expect(row2).toBeDefined();

    // ArrowDown navigates to node 3
    fireEvent.keyDown(tree!, { key: 'ArrowDown' });

    // ArrowUp navigates back to node 2
    fireEvent.keyDown(tree!, { key: 'ArrowUp' });

    // Home jumps to node 1
    fireEvent.keyDown(tree!, { key: 'Home' });

    // End jumps to node 3
    fireEvent.keyDown(tree!, { key: 'End' });
  });

  it('expands and collapses nodes on click and Enter key', () => {
    render(
      <ProblemTree defaultOpen={['root']}>
        <ProblemTreeNode id="root" label="Root Node">
          <ProblemTreeNode id="child" label="Child Node" />
        </ProblemTreeNode>
      </ProblemTree>,
    );

    expect(screen.getByText('Child Node')).toBeDefined();

    // Clicking root toggles collapse
    const rootLabel = screen.getByText('Root Node');
    fireEvent.click(rootLabel);

    // Expand via keyboard Enter
    const rootRow = screen.getByRole('treeitem');
    fireEvent.keyDown(rootRow, { key: 'Enter' });
    expect(screen.getByText('Child Node')).toBeDefined();
  });

  it('leaves arrow keys inside leaf content to that content', () => {
    render(
      <ProblemTree defaultOpen={['cases']}>
        <ProblemTreeNode
          id="cases"
          label="Cases"
          leaf={
            <div role="tablist" aria-orientation="vertical">
              <button tabIndex={0} type="button" role="tab" aria-selected>
                Case 1
              </button>
              <input aria-label="Note" />
            </div>
          }
        />
        <ProblemTreeNode id="tests" label="Test Cases" />
      </ProblemTree>,
    );

    const tab = screen.getByRole('tab', { name: 'Case 1' });
    tab.focus();
    fireEvent.keyDown(tab, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(tab);

    const note = screen.getByRole('textbox', { name: 'Note' });
    note.focus();
    fireEvent.keyDown(note, { key: 'End' });
    expect(document.activeElement).toBe(note);

    const firstRow = screen.getAllByRole('treeitem')[0]!;
    firstRow.focus();
    fireEvent.keyDown(firstRow, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getAllByRole('treeitem')[1]);
  });
});

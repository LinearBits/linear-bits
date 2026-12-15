/** @vitest-environment happy-dom */
import { useLayoutEffect, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { BoardProvider, useBoard } from '@/surfaces/collaboration/board';
import { ACCENTS } from '../layout/layout';
import { NodePropertiesBody } from './NodePropertiesBody';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ mode: 'visualize' }),
}));

const seat = vi.hoisted(() => ({
  canModify: true,
  collab: null as { isCollaborating: boolean; isHost: boolean } | null,
}));
vi.mock('@/lib/canvas/canvasActions', () => ({ useCanModifyCanvas: () => seat.canModify }));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => seat.collab,
}));

let api: ReturnType<typeof useBoard> | null = null;

function Seed({ node }: { node: PanelFlowNode }) {
  const board = useBoard();
  api = board;
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    board.setNodes([node]);
    setReady(true);
  }, [board, node]);
  return ready ? <NodePropertiesBody /> : null;
}

function renderInspector(node: PanelFlowNode) {
  return render(
    <BoardProvider>
      <Seed node={node} />
    </BoardProvider>,
  );
}

describe('NodePropertiesBody', () => {
  afterEach(() => {
    seat.canModify = true;
    seat.collab = null;
  });

  it('keeps a host-locked panel locked for a guest who may move panels', () => {
    seat.collab = { isCollaborating: true, isHost: false };
    renderInspector({
      id: 'prompt-1',
      type: 'panel',
      selected: true,
      draggable: false,
      position: { x: 0, y: 0 },
      data: { kind: 'notes', title: 'Prompt', locked: true },
    });
    const unlock = screen.getByRole('button', { name: 'Unlock panel' }) as HTMLButtonElement;
    expect(screen.getByText('Only the host can unlock this panel.')).toBeTruthy();
    expect(unlock.disabled).toBe(true);
    fireEvent.click(unlock);
    expect((api!.getNode('prompt-1')!.data as { locked: boolean }).locked).toBe(true);
  });

  it('gives a seat that may not modify the board a read-only inspector', () => {
    seat.canModify = false;
    seat.collab = { isCollaborating: true, isHost: false };
    renderInspector({
      id: 'notes-1',
      type: 'panel',
      selected: true,
      position: { x: 0, y: 0 },
      data: { kind: 'notes', title: 'Notes' },
    });
    const title = screen.getByRole('textbox', { name: 'Panel title' }) as HTMLInputElement;
    expect(screen.getByText('Read only')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Width' }).readOnly).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Height' }).readOnly).toBe(
      true,
    );
    expect(screen.getByRole('slider', { name: 'Opacity' }).getAttribute('aria-valuetext')).toBe(
      '100%',
    );
    fireEvent.change(title, { target: { value: 'Renamed' } });
    fireEvent.blur(title);
    expect((api!.getNode('notes-1')!.data as { title: string }).title).toBe('Notes');
    fireEvent.click(screen.getByRole('button', { name: `Accent ${ACCENTS[1]}` }));
    expect((api!.getNode('notes-1')!.data as { accent?: string }).accent).toBeUndefined();
    expect((screen.getByRole('button', { name: 'Lock panel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('edits title, accent, and lock on the selected panel', () => {
    renderInspector({
      id: 'notes-1',
      type: 'panel',
      selected: true,
      position: { x: 0, y: 0 },
      width: 400,
      height: 280,
      data: { kind: 'notes', title: 'Notes' },
    });

    const title = screen.getByRole('textbox', { name: 'Panel title' }) as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'Hiring signals' } });
    fireEvent.blur(title);
    expect((api!.getNode('notes-1')!.data as { title: string }).title).toBe('Hiring signals');
    expect((api!.getNode('notes-1')!.data as { customTitle: boolean }).customTitle).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: `Accent ${ACCENTS[1]}` }));
    expect((api!.getNode('notes-1')!.data as { accent: string }).accent).toBe(ACCENTS[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Lock panel' }));
    expect((api!.getNode('notes-1')!.data as { locked: boolean }).locked).toBe(true);
    expect(api!.getNode('notes-1')!.draggable).toBe(false);
    expect(screen.getByRole('button', { name: 'Unlock panel' })).toBeTruthy();
  });

  it('keeps composition input active and labels the independently editable stroke', () => {
    renderInspector({
      id: 'notes-1',
      type: 'panel',
      selected: true,
      position: { x: 0, y: 0 },
      data: { kind: 'notes', title: 'Notes' },
    });
    const title = screen.getByRole('textbox', { name: 'Panel title' });
    title.focus();
    fireEvent.change(title, { target: { value: '作業' } });
    fireEvent.keyDown(title, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(title);
    fireEvent.keyDown(title, { key: 'Enter' });
    expect(api!.getNode('notes-1')!.data.title).toBe('作業');
    const stroke = screen.getByRole('button', { name: `Stroke ${ACCENTS[1]}` });
    fireEvent.click(stroke);
    expect(stroke.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: 'Fill' })).toBeTruthy();
    fireEvent.click(stroke);
    expect(stroke.getAttribute('aria-pressed')).toBe('false');
  });

  it('clamps resizable panel dimensions to safe boundaries', () => {
    renderInspector({
      id: 'code-1',
      type: 'panel',
      selected: true,
      position: { x: 0, y: 0 },
      width: 400,
      height: 280,
      data: { kind: 'code', title: 'Code Editor' },
    });

    const widthField = screen.getByRole('spinbutton', { name: 'Width' });
    // Attempting extreme width 10000 should be clamped to 4000
    fireEvent.change(widthField, { target: { value: '10000' } });
    fireEvent.blur(widthField);
    expect(api!.getNode('code-1')!.width).toBe(4000);

    // Attempting sub-minimum width 10 should be clamped to 120
    fireEvent.change(widthField, { target: { value: '10' } });
    fireEvent.blur(widthField);
    expect(api!.getNode('code-1')!.width).toBe(120);
  });

  it('lets a size and opacity be typed one digit at a time', () => {
    renderInspector({
      id: 'code-1',
      type: 'panel',
      selected: true,
      position: { x: 0, y: 0 },
      width: 400,
      height: 280,
      data: { kind: 'code', title: 'Code Editor' },
    });

    const widthField = screen.getByRole('spinbutton', { name: 'Width' }) as HTMLInputElement;
    // Each keystroke appends to whatever the field shows now.
    const type = (field: HTMLInputElement, keys: string) => {
      for (const key of keys) fireEvent.change(field, { target: { value: field.value + key } });
    };
    fireEvent.change(widthField, { target: { value: '' } });
    type(widthField, '500');
    expect(widthField.value).toBe('500');
    expect(api!.getNode('code-1')!.width).toBe(500);

    const opacityField = screen.getByRole('spinbutton', { name: 'Opacity' }) as HTMLInputElement;
    fireEvent.change(opacityField, { target: { value: '' } });
    type(opacityField, '50');
    fireEvent.blur(opacityField);
    expect((api!.getNode('code-1')!.data as { style?: { opacity?: number } }).style?.opacity).toBe(
      50,
    );
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DialogTemplateRail,
  DialogTemplateToggle,
  FormProgressPill,
  LivePreviewBlock,
  MultiPillChoiceGroup,
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
} from './DialogStudio';
import { Field, TextInput } from './formControls';
import { DialogFooter, SectionedDialog, SidePanel } from './SectionedDialog';

afterEach(cleanup);

describe('DialogStudio primitives', () => {
  it('filters and selects items in DialogTemplateRail', () => {
    const onSelect = vi.fn();
    render(
      <DialogTemplateRail
        activeId="select-all"
        onSelect={onSelect}
        items={[
          {
            id: 'select-all',
            badge: 'SELECT',
            badgeTone: 'good',
            title: 'Enable read access for all users',
            description: 'Public SELECT policy.',
          },
          {
            id: 'insert-auth',
            badge: 'INSERT',
            badgeTone: 'warn',
            title: 'Enable insert for authenticated users',
            description: 'Auth-only INSERT policy.',
          },
          {
            id: 'delete-own',
            badge: 'DELETE',
            badgeTone: 'bad',
            title: 'Enable delete based on user_id',
            description: 'Owner DELETE policy.',
          },
          {
            id: 'update-own',
            badge: 'UPDATE',
            badgeTone: 'accent',
            title: 'Enable update based on user_id',
            description: 'Owner UPDATE policy.',
          },
        ]}
      />,
    );

    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'delete' } });
    expect(screen.queryByRole('button', { name: /read access/i })).toBeNull();
    const deleteBtn = screen.getByRole('button', { name: /Enable delete based on user_id/i });
    fireEvent.click(deleteBtn);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'delete-own' }));

    fireEvent.change(search, { target: { value: 'nonexistent' } });
    expect(screen.getByText('No matching templates.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: /read access/i })).toBeTruthy();
  });

  it('supports arrow-key roving selection in PillChoiceGroup', () => {
    const onChange = vi.fn();
    render(
      <PillChoiceGroup
        aria-label="Policy Command"
        value="SELECT"
        onChange={onChange}
        options={[
          { value: 'SELECT', label: 'SELECT' },
          { value: 'INSERT', label: 'INSERT' },
          { value: 'DELETE', label: 'DELETE' },
        ]}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Policy Command' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('INSERT');
    fireEvent.keyDown(group, { key: 'End' });
    expect(onChange).toHaveBeenCalledWith('DELETE');
  });

  it('toggles values in MultiPillChoiceGroup and QuickFillChips', () => {
    const onMulti = vi.fn();
    const onQuick = vi.fn();
    render(
      <>
        <MultiPillChoiceGroup
          aria-label="Plans"
          values={['pro']}
          onChange={onMulti}
          options={[
            { value: 'pro', label: 'Pro' },
            { value: 'team', label: 'Team' },
          ]}
        />
        <QuickFillChips
          activeValue="30"
          onPick={onQuick}
          options={[
            { label: '7d', value: '7' },
            { label: '30d', value: '30' },
          ]}
        />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Team' }));
    expect(onMulti).toHaveBeenCalledWith(['pro', 'team']);
    fireEvent.click(screen.getByRole('button', { name: '7d' }));
    expect(onQuick).toHaveBeenCalledWith('7');
  });

  it('renders Field with inline SyntaxClauseChip and quickFill slot', () => {
    render(
      <Field
        label="Policy Command"
        afterLabel={<SyntaxClauseChip>for</SyntaxClauseChip>}
        quickFill={<QuickFillChips options={[{ label: 'ALL', value: 'ALL' }]} onPick={vi.fn()} />}
      >
        <TextInput aria-label="Command" />
      </Field>,
    );
    expect(screen.getByText('for')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ALL' })).toBeTruthy();
  });

  it('renders LivePreviewBlock with numbered lines and inline editor', () => {
    render(
      <LivePreviewBlock
        lockedHint="Use options above to edit"
        lines={['create policy "read_all"', 'on "public"."items"']}
        inlineEditor={<input aria-label="SQL expression" defaultValue="true" />}
        trailingLine=");"
      />,
    );
    expect(screen.getByText('Use options above to edit')).toBeTruthy();
    expect(screen.getByLabelText('SQL expression')).toBeTruthy();
    expect(screen.getByText(');')).toBeTruthy();
  });

  it('jumps to next missing required field via FormProgressPill', () => {
    const onJump = vi.fn();
    render(<FormProgressPill completed={1} total={3} nextLabel="Email" onJumpNext={onJump} />);
    fireEvent.click(screen.getByRole('button', { name: /2 required · Email/i }));
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it('toggles SidePanel template rail and protects dirty drafts with inline discard bar', () => {
    const onClose = vi.fn();
    render(
      <SidePanel
        open
        onClose={onClose}
        title="Create policy"
        dirty
        expandable
        sideRail={
          <DialogTemplateRail items={[{ id: 't1', title: 'Read all' }]} onSelect={vi.fn()} />
        }
        sideRailCount={1}
        footer={
          <button tabIndex={0} type="submit">
            Save policy
          </button>
        }
      >
        <input aria-label="Policy Name" />
      </SidePanel>,
    );

    // Template rail is open by default and toggles cleanly via the header toggle
    expect(screen.getByRole('button', { name: 'Read all' })).toBeTruthy();
    const hideToggle = screen.getByRole('button', { name: 'Hide templates' });
    fireEvent.click(hideToggle);
    expect(screen.queryByRole('button', { name: 'Read all' })).toBeNull();
    const showToggle = screen.getByRole('button', { name: 'Show templates' });
    fireEvent.click(showToggle);
    expect(screen.getByRole('button', { name: 'Read all' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Expand panel width' }));
    expect(screen.getByRole('button', { name: 'Compact panel width' })).toBeTruthy();

    // Closing a dirty panel shows inline discard bar rather than immediately closing
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Discard unsaved changes?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fires onSubmitShortcut on Cmd/Ctrl+Enter inside SectionedDialog', () => {
    const onSubmitShortcut = vi.fn();
    render(
      <SectionedDialog open onClose={vi.fn()} labelledBy="t" onSubmitShortcut={onSubmitShortcut}>
        <h2 id="t">Edit</h2>
        <input aria-label="Name" />
        <DialogFooter>
          <button tabIndex={0} type="button">
            Save
          </button>
        </DialogFooter>
      </SectionedDialog>,
    );
    fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter', metaKey: true });
    expect(onSubmitShortcut).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText('Name'), {
      key: 'Enter',
      metaKey: true,
      repeat: true,
    });
    expect(onSubmitShortcut).toHaveBeenCalledTimes(1);
  });

  it('renders DialogTemplateToggle pressed state', () => {
    const onToggle = vi.fn();
    render(<DialogTemplateToggle open count={5} onToggle={onToggle} />);
    const btn = screen.getByRole('button', { name: 'Hide templates' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('supports saving, sharing, and deleting templates directly from DialogTemplateRail', () => {
    const onSaveCurrent = vi.fn();
    const onShare = vi.fn();
    const onDelete = vi.fn();
    render(
      <DialogTemplateRail
        title="Product templates"
        items={[
          {
            id: 'saved-1',
            title: 'Bulk Spice Pack',
            badge: 'SAVED',
            badgeTone: 'accent',
            removable: true,
            shareable: true,
          },
        ]}
        onSelect={vi.fn()}
        onShare={onShare}
        onDelete={onDelete}
        onSaveCurrent={onSaveCurrent}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Share Bulk Spice Pack with company/i }));
    expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ id: 'saved-1' }));

    fireEvent.click(screen.getByRole('button', { name: /Delete Bulk Spice Pack/i }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'saved-1' }));

    fireEvent.click(screen.getByRole('button', { name: /Save current as template/i }));
    expect(onSaveCurrent).toHaveBeenCalledTimes(1);
  });

  it('offers save CTA inside empty DialogTemplateRail', () => {
    const onSaveCurrent = vi.fn();
    render(
      <DialogTemplateRail
        title="Category templates"
        items={[]}
        emptyLabel="No templates yet."
        onSelect={vi.fn()}
        onSaveCurrent={onSaveCurrent}
        saveCurrentLabel="Save form as template"
      />,
    );
    const buttons = screen.getAllByRole('button', { name: /Save form as template/i });
    expect(buttons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(buttons[0]!);
    expect(onSaveCurrent).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PresetPopover } from './PresetPopover';

const access = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  pending: false,
  needsSignIn: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

function openPresets() {
  const onSaveCustom = vi.fn();
  render(<PresetPopover onApply={vi.fn()} onSaveCustom={onSaveCustom} />);
  fireEvent.click(screen.getByRole('button', { name: 'Layout presets' }));
  return onSaveCustom;
}

describe('PresetPopover save', () => {
  beforeEach(() => {
    access.canMark = false;
    access.canSave = true;
    access.savesToAccount = false;
    access.needsSignIn = false;
    access.planUnresolved = false;
    access.requireAccount.mockClear();
  });

  it('lets a Free viewer save a layout in this browser without a Pro wall', () => {
    openPresets();
    const save = screen.getByRole('button', { name: 'Save current as…' });
    expect(save.querySelector('.lucide-save')).toBeTruthy();
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(save);
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('keeps the lock for a viewer who cannot save at all (read-only staff view)', () => {
    access.canSave = false;
    openPresets();
    const save = screen.getByRole('button', { name: 'Save current as…' });
    expect(save.querySelector('[data-pro-lock]')).toBeTruthy();
  });

  it('shows the plain wording without a lock while the plan is unresolved', () => {
    access.planUnresolved = true;
    openPresets();
    const save = screen.getByRole('button', { name: 'Save current as…' });
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('leaves the Enter and Escape that end an IME composition to the IME', () => {
    const onSaveCustom = openPresets();
    fireEvent.click(screen.getByRole('button', { name: 'Save current as…' }));
    const name = screen.getByPlaceholderText('Preset name…');
    fireEvent.change(name, { target: { value: 'ぼーど' } });
    fireEvent.keyDown(name, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(name, { key: 'Escape', keyCode: 229 });
    expect(onSaveCustom).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Preset name…')).toHaveProperty('value', 'ぼーど');
  });

  it('shows no lock for a viewer who keeps layouts', () => {
    access.canMark = true;
    access.savesToAccount = true;
    openPresets();
    expect(
      screen.getByRole('button', { name: 'Save current as…' }).querySelector('[data-pro-lock]'),
    ).toBeNull();
  });
});

/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IdeaBoardViewsMenu } from './IdeaBoardViewsMenu';

afterEach(cleanup);

describe('board views menu', () => {
  it('keeps templates, outline and slide editing in one keyboard accessible menu', () => {
    const onTemplates = vi.fn();
    const onOutline = vi.fn();
    const onSlides = vi.fn();
    render(
      <IdeaBoardViewsMenu
        canEdit
        outlineOpen={false}
        slidesOpen={false}
        onTemplates={onTemplates}
        onOutline={onOutline}
        onSlides={onSlides}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Board views and templates' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu', { name: 'Board views and templates' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Edit slides' }));
    expect(onSlides).toHaveBeenCalledOnce();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Template gallery' }));
    expect(onTemplates).toHaveBeenCalledOnce();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Board outline' }));
    expect(onOutline).toHaveBeenCalledOnce();
  });

  it('keeps viewing available when board editing is off', () => {
    render(
      <IdeaBoardViewsMenu
        canEdit={false}
        outlineOpen
        slidesOpen={false}
        onTemplates={vi.fn()}
        onOutline={vi.fn()}
        onSlides={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Board views and templates' }));
    expect(
      (screen.getByRole('menuitem', { name: 'Template gallery' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      screen.getByRole('menuitemcheckbox', { name: 'Board outline' }).getAttribute('aria-checked'),
    ).toBe('true');
  });
});

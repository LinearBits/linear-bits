/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ToastContext, type ToastAction } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { EventTypeTemplateGalleryModal } from './EventTypeTemplateGalleryModal';
import { SaveEventTypeTemplate } from './SaveEventTypeTemplate';
import { EVENT_TYPE_LIBRARY, EVENT_TYPE_TEMPLATES } from './eventTypeTemplates';

const toasts: { message: string; action?: ToastAction | undefined }[] = [];
const toastApi = {
  push: (message: string, _tone?: string, action?: ToastAction) =>
    void toasts.push({ message, action }),
};

function open(props: Partial<Parameters<typeof EventTypeTemplateGalleryModal>[0]> = {}) {
  const onUse = vi.fn();
  const onStartBlank = vi.fn();
  render(
    <ToastContext.Provider value={toastApi}>
      <EventTypeTemplateGalleryModal
        open
        timezone="Africa/Cairo"
        onClose={vi.fn()}
        onUse={onUse}
        onStartBlank={onStartBlank}
        {...props}
      />
    </ToastContext.Provider>,
  );
  return { onUse, onStartBlank };
}
const card = (name: string) => screen.getByRole('button', { name });

describe('EventTypeTemplateGalleryModal', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    resetTemplateLibrariesForTests();
    toasts.length = 0;
  });

  it('filters by group and finds a template by what it is for', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Health and wellness/ }));
    expect(card('Personal training')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Product demo' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'repair' } });
    expect(card('Home or site visit')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('asks for the missing answer, then hands over a finished form', () => {
    const { onUse } = open({ places: ['https://meet.example.com/omar'] });
    fireEvent.click(card('Product demo'));
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse).not.toHaveBeenCalled();
    expect(screen.getByText('Add product or service')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Product or service'), {
      target: { value: 'Northwind Till' },
    });
    fireEvent.click(screen.getByRole('button', { name: '45 minutes' }));
    fireEvent.click(screen.getByRole('button', { name: 'https://meet.example.com/omar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(onUse.mock.calls[0]![0]).toMatchObject({
      title: 'Demo of Northwind Till',
      durationMinutes: 45,
      location: 'https://meet.example.com/omar',
      timezone: 'Africa/Cairo',
      kind: 'meeting',
      bufferAfterMin: 10,
    });
    expect(onUse.mock.calls[0]![0].description).toContain('See Northwind Till with your own work');
  });

  it('offers the same product next time', () => {
    open();
    fireEvent.click(card('Product demo'));
    fireEvent.change(screen.getByLabelText('Product or service'), { target: { value: 'Till' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    cleanup();
    open();
    fireEvent.click(card('Live support session'));
    expect(screen.getByLabelText<HTMLInputElement>('Product or service').value).toBe('Till');
  });

  it('leaves an empty place out, and asks for one the description needs', () => {
    const place = [{ key: 'place', label: 'Where you meet', optional: true }];
    const save = (title: string, description: string) =>
      templateLibrary('learn', EVENT_TYPE_LIBRARY).save({
        title,
        payload: {
          ...EVENT_TYPE_TEMPLATES[0]!.payload,
          length: undefined,
          title,
          location: '{{place}}',
          description,
        },
        variables: place,
      });
    save('Studio tour', 'See the rooms.');
    save('Studio visit', 'We meet at {{place}}.');
    const { onUse } = open();
    fireEvent.click(card('Studio tour'));
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse.mock.calls[0]![0]).toMatchObject({ location: '', description: 'See the rooms.' });

    fireEvent.click(screen.getByRole('button', { name: 'All templates' }));
    fireEvent.click(card('Studio visit'));
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('“Where you meet”');
    fireEvent.change(screen.getByLabelText(/^Where you meet/), { target: { value: 'Room 4' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse.mock.calls[1]![0]).toMatchObject({
      location: 'Room 4',
      description: 'We meet at Room 4.',
    });
  });

  it('starts from scratch', () => {
    const { onStartBlank } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Start from scratch' }));
    expect(onStartBlank).toHaveBeenCalledTimes(1);
  });

  it('still asks how long after you rename your copy of a template', () => {
    const { onUse } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Make Discovery call yours' }));
    fireEvent.click(screen.getByRole('button', { name: /^Edit Discovery call/ }));
    const editor = screen.getByRole('dialog', { name: /^Edit/ });
    fireEvent.change(within(editor).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'First chat' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: /^Save/ }));
    fireEvent.click(card('First chat'));
    fireEvent.click(screen.getByRole('button', { name: '20 minutes' }));
    for (const field of screen.queryAllByRole<HTMLInputElement>('textbox')) {
      if (!field.value) fireEvent.change(field, { target: { value: 'Shop till' } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    expect(onUse.mock.calls[0]![0]).toMatchObject({ durationMinutes: 20 });
  });

  it('keeps a form as your own template and brings back a deleted one', () => {
    render(
      <ToastContext.Provider value={toastApi}>
        <SaveEventTypeTemplate
          onClose={vi.fn()}
          input={{
            title: 'Studio tour',
            location: 'Zoom',
            description: 'Join on Zoom.',
            durationMinutes: 25,
            minNoticeMin: 2880,
          }}
        />
      </ToastContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn Zoom into Place' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(toasts.at(-1)?.message).toBe('Saved “Studio tour” to your templates');
    const saved = templateLibrary('learn', EVENT_TYPE_LIBRARY).getState().items[0];
    expect(saved?.payload).toMatchObject({
      location: '{{place}}',
      description: 'Join on {{place}}.',
      durationMinutes: 25,
      minNoticeMin: 2880,
    });

    cleanup();
    const { onUse } = open();
    const own = screen.getAllByRole('listitem')[0]!;
    expect(within(own.closest('li')!).getByText('Yours')).toBeTruthy();
    fireEvent.click(within(own).getByRole('button', { name: 'Delete Studio tour' }));
    expect(screen.queryByRole('button', { name: 'Studio tour' })).toBeNull();
    fireEvent.click(card('Product demo'));
    fireEvent.click(screen.getByRole('button', { name: 'All templates' }));
    toasts.at(-1)?.action?.onClick();
    return vi.waitFor(() => {
      fireEvent.click(card('Studio tour'));
      fireEvent.click(screen.getByRole('button', { name: 'Microsoft Teams' }));
      fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
      expect(onUse.mock.calls[0]![0]).toMatchObject({
        location: 'Microsoft Teams',
        durationMinutes: 25,
      });
    });
  });
});

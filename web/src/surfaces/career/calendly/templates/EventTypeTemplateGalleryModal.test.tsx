/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EventTypeTemplateGalleryModal } from './EventTypeTemplateGalleryModal';
import { EVENT_TYPE_TEMPLATES } from './eventTypeTemplates';

describe('EventTypeTemplateGalleryModal', () => {
  it('renders all template categories and cards when open', () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    const onStartBlank = vi.fn();

    render(
      <EventTypeTemplateGalleryModal
        open
        onClose={onClose}
        onSelectTemplate={onSelect}
        onStartBlank={onStartBlank}
      />,
    );

    expect(screen.getByText('Choose an Event Type Template')).toBeTruthy();
    expect(screen.getByText('Technical Screen — DSA & Live Code')).toBeTruthy();
    expect(screen.getByText('System Design Architecture Loop')).toBeTruthy();
    expect(screen.getByText('Behavioral & Leadership Deep Dive')).toBeTruthy();
    expect(screen.getByText('Mentorship & Career Strategy')).toBeTruthy();
    expect(screen.getByText('15-Min Quick Intro & Sync')).toBeTruthy();
  });

  it('filters by category pills', () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    const onStartBlank = vi.fn();

    render(
      <EventTypeTemplateGalleryModal
        open
        onClose={onClose}
        onSelectTemplate={onSelect}
        onStartBlank={onStartBlank}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /System design/ }));
    expect(screen.getByText('System Design Architecture Loop')).toBeTruthy();
    expect(screen.queryByText('15-Min Quick Intro & Sync')).toBeNull();
  });

  it('selects a template when "Use this template" is clicked', () => {
    const onSelect = vi.fn();

    render(
      <EventTypeTemplateGalleryModal
        open
        onClose={vi.fn()}
        onSelectTemplate={onSelect}
        onStartBlank={vi.fn()}
      />,
    );

    const useButtons = screen.getAllByRole('button', { name: 'Use this template' });
    fireEvent.click(useButtons[0]!);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(EVENT_TYPE_TEMPLATES[0]);
  });

  it('calls onStartBlank when clicking Start from scratch', () => {
    const onStartBlank = vi.fn();

    render(
      <EventTypeTemplateGalleryModal
        open
        onClose={vi.fn()}
        onSelectTemplate={vi.fn()}
        onStartBlank={onStartBlank}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start from scratch' }));
    expect(onStartBlank).toHaveBeenCalledTimes(1);
  });
});

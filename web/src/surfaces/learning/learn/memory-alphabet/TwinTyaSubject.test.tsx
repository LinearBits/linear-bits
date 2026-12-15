/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TwinTyaSubject } from './TwinTyaSubject';

describe('TwinTyaSubject', () => {
  it('renders one reusable, equal-size Tya figure twice, mirrored inward for a high-five', () => {
    render(<TwinTyaSubject data-testid="twin-tya" />);
    const svg = screen.getByTestId('twin-tya');
    const figures = svg.querySelectorAll('[data-character="tya"]');

    expect(figures).toHaveLength(2);
    expect(figures[0]!.getAttribute('transform')).toBe('translate(12 0)');
    expect(figures[1]!.getAttribute('transform')).toBe('translate(168 0) scale(-1 1)');
    expect(figures[0]!.innerHTML).toBe(figures[1]!.innerHTML);
    expect(svg.querySelectorAll('.tya-subject__high-five-hand')).toHaveLength(2);
  });

  it('carries the canonical Tya silhouette and costume on both sisters', () => {
    render(<TwinTyaSubject data-testid="twin-tya" />);
    const figures = screen.getByTestId('twin-tya').querySelectorAll('[data-character="tya"]');

    for (const figure of figures) {
      expect(figure.querySelectorAll('.tya-subject__ponytail')).toHaveLength(1);
      expect(figure.querySelectorAll('.tya-subject__hoodie')).toHaveLength(2);
      expect(figure.querySelectorAll('.tya-subject__tee')).toHaveLength(1);
      expect(figure.querySelectorAll('.tya-subject__tee-mark')).toHaveLength(1);
      expect(figure.querySelectorAll('.tya-subject__pants')).toHaveLength(1);
      expect(figure.querySelectorAll('.tya-subject__sneaker')).toHaveLength(2);
      expect(figure.querySelectorAll('.tya-subject__face')).toHaveLength(1);
      expect(figure.querySelectorAll('.tya-subject__eye')).toHaveLength(2);
    }
  });

  it('is a native, caption-free SVG with no raster image or IDs', () => {
    render(<TwinTyaSubject data-testid="twin-tya" aria-label="Twin Tya sisters" width={180} />);
    const svg = screen.getByTestId('twin-tya');

    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 180 120');
    expect(svg.getAttribute('aria-label')).toBe('Twin Tya sisters');
    expect(svg.getAttribute('width')).toBe('180');
    expect(svg.querySelector('image')).toBeNull();
    expect(svg.querySelector('text')).toBeNull();
    expect(svg.querySelector('[id]')).toBeNull();
  });
});

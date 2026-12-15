/** @vitest-environment happy-dom */

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { GENERATED_PROBLEM_MEMORY_ROOMS } from '@/content/_generated/problemMemoryRoomIndex';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { WhyYouBlankPage } from './WhyYouBlankPage';

describe('WhyYouBlankPage', () => {
  it('renders initial problem guide and allows switching problems', () => {
    render(<WhyYouBlankPage />);

    expect(screen.getByRole('heading', { name: /why you blank on coding problems/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /trapping rain water/i })).toBeTruthy();

    const courseBtn = screen.getByRole('button', { name: /course schedule/i });
    fireEvent.click(courseBtn);

    expect(screen.getByRole('heading', { name: /course schedule/i })).toBeTruthy();
    expect(screen.getByText(/a path back to an active course forms a cycle/i)).toBeTruthy();
  });

  it("opens each guide's own Memory House room, never a /#p/ id the catalog lacks", () => {
    render(<WhyYouBlankPage />);
    const guides = within(screen.getByRole('navigation', { name: /select problem guide/i }));
    const opened = new Map<string, string>();
    for (const button of guides.getAllByRole('button')) {
      fireEvent.click(button);
      const href = screen.getByRole('link', { name: /in bigo city/i }).getAttribute('href')!;
      const url = new URL(href, 'https://linearbits.test');
      expect(url.pathname, button.textContent ?? '').toBe('/learn/memory-rooms');
      const id = decodeURIComponent(url.hash.replace(/^#p\//, ''));
      expect(authoringCatalog.getItem(id)?.kind, id).toBe('problem');
      expect(GENERATED_PROBLEM_MEMORY_ROOMS[id], id).toBeDefined();
      opened.set(button.textContent ?? '', id);
    }
    expect(opened.get('Two Sum II (Sorted Array)')).toBe('two-sum-sorted');
    expect(opened.get('LRU Cache')).toBe('lru-cache-core');
  });
});

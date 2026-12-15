/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CategoryMemoryRoomsGridPage } from './CategoryMemoryRoomsGridPage';
import type { MemoryRoomDoor } from '@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk';

const mockDoors: MemoryRoomDoor[] = [
  {
    itemId: 'prep-arrays-two-sum',
    pluginId: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    courseId: 'arrays',
    courseTitle: 'Arrays',
    topicId: 'searching',
    topicTitle: 'Searching',
    ordinal: 1,
    roomKey: 'prep-arrays-two-sum',
  },
  {
    itemId: 'prep-arrays-trap-rain-water',
    pluginId: 'trap-rain-water',
    title: 'Trapping Rain Water',
    difficulty: 'Hard',
    courseId: 'arrays',
    courseTitle: 'Arrays',
    topicId: 'two-pointers',
    topicTitle: 'Two Pointers',
    ordinal: 2,
    roomKey: 'prep-arrays-trap-rain-water',
  },
  {
    itemId: 'prep-dp-climbing-stairs',
    pluginId: 'climbing-stairs',
    title: 'Climbing Stairs',
    difficulty: 'Easy',
    courseId: 'dynamic-programming',
    courseTitle: 'Dynamic Programming',
    topicId: '1d-dp',
    topicTitle: '1D DP',
    ordinal: 3,
    roomKey: 'prep-dp-climbing-stairs',
  },
  {
    itemId: 'number-of-islands',
    pluginId: 'number-of-islands',
    title: 'Number of Islands',
    difficulty: 'Medium',
    courseId: 'graphs',
    courseTitle: 'Graphs',
    topicId: 'grid-search',
    topicTitle: 'Grid Search',
    ordinal: 4,
    roomKey: 'number-of-islands',
  },
];

vi.mock('@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk', () => ({
  useMemoryRoomWalk: () => ({
    doors: mockDoors,
    door: (id: string) => mockDoors.find((d) => d.itemId === id),
  }),
}));

const DAY_MS = 86_400_000;
const reviewCards: Record<
  string,
  { problemId: string; due: number; intervalDays: number; reps: number }
> = {
  // Past half of a 4-day interval: fading.
  'prep-arrays-two-sum': {
    problemId: 'prep-arrays-two-sum',
    due: Date.now() + DAY_MS,
    intervalDays: 4,
    reps: 2,
  },
  // Saved before the alias collapse: stored under the legacy id.
  'imp-24-number-of-islands': {
    problemId: 'imp-24-number-of-islands',
    due: Date.now() + DAY_MS,
    intervalDays: 4,
    reps: 2,
  },
  'prep-dp-climbing-stairs': {
    problemId: 'prep-dp-climbing-stairs',
    due: Date.now() - DAY_MS,
    intervalDays: 3,
    reps: 1,
  },
};

vi.mock('@/surfaces/learning/learn/memory-room/study/recallReview', () => ({
  useMemoryRoomReviewCards: () => reviewCards,
}));

const catalog = {
  get items() {
    return mockDoors.map((door) => ({ id: door.itemId, pluginId: door.pluginId }));
  },
  getItem(id: string) {
    const itemId = id === 'imp-24-number-of-islands' ? 'number-of-islands' : id;
    return this.items.find((item) => item.id === itemId);
  },
};

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog }),
}));

vi.mock('@/surfaces/learning/learn/memory-rooms/doorPlate', () => ({
  memoryRoomDoorPlate: (door: MemoryRoomDoor) => `https://cdn.example.com/${door.itemId}.webp`,
}));

describe('CategoryMemoryRoomsGridPage', () => {
  function renderWithRouter(initialEntry = '/admin/memory-rooms/grid/arrays') {
    const normalized = initialEntry.startsWith('/admin/') ? initialEntry : `/admin${initialEntry}`;
    return render(
      <MemoryRouter initialEntries={[normalized]}>
        <Routes>
          <Route path="/admin/memory-rooms/grid" element={<CategoryMemoryRoomsGridPage />} />
          <Route
            path="/admin/memory-rooms/grid/:categoryId"
            element={<CategoryMemoryRoomsGridPage />}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders category header, title, and tabs', () => {
    renderWithRouter('/memory-rooms/grid/arrays');

    expect(screen.queryByRole('main')).toBeNull();
    expect(screen.getByRole('region', { name: 'Arrays memory rooms' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Arrays Memory Rooms' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Arrays 2/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Dynamic Programming 1/ })).toBeTruthy();
  });

  it('renders memory room cards with title, ordinal, and walk link', () => {
    renderWithRouter('/memory-rooms/grid/arrays');

    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.getByText('Trapping Rain Water')).toBeTruthy();
    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();

    const walkBtn = screen.getByRole('link', { name: /Start Category Walk/ });
    expect(walkBtn.getAttribute('href')).toBe(
      '/learn/memory-rooms#w/course/arrays/p/prep-arrays-two-sum',
    );
  });

  it('filters cards by search query', () => {
    renderWithRouter('/memory-rooms/grid/arrays');

    const searchInput = screen.getByPlaceholderText(/Filter Arrays rooms by title/);
    fireEvent.change(searchInput, { target: { value: 'Trapping' } });

    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.getByText('Trapping Rain Water')).toBeTruthy();
  });

  it('filters cards by difficulty', () => {
    renderWithRouter('/memory-rooms/grid/arrays');

    const hardPill = screen.getByRole('button', { name: 'Hard' });
    fireEvent.click(hardPill);

    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.getByText('Trapping Rain Water')).toBeTruthy();

    const easyPill = screen.getByRole('button', { name: 'Easy' });
    fireEvent.click(easyPill);

    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.queryByText('Trapping Rain Water')).toBeNull();
  });

  it('filters cards by recall state', () => {
    renderWithRouter('/memory-rooms/grid/arrays');
    // The grades are the operator's own, so the filter says so.
    expect(screen.getByRole('group', { name: 'Your recall state filter' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Fading' }));
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.queryByText('Trapping Rain Water')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'New room' }));
    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.getByText('Trapping Rain Water')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Due now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.getByText('Trapping Rain Water')).toBeTruthy();
  });

  it('reads grades a canonical door stored under its legacy id', () => {
    renderWithRouter('/memory-rooms/grid/graphs');

    fireEvent.click(screen.getByRole('button', { name: 'Fading' }));
    expect(screen.getByText('Number of Islands')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'New room' }));
    expect(screen.queryByText('Number of Islands')).toBeNull();
  });

  it('reads due and firm from the FSRS review card the room shares with its problem', () => {
    renderWithRouter('/memory-rooms/grid/dynamic-programming');

    fireEvent.click(screen.getByRole('button', { name: 'Due now' }));
    expect(screen.getByText('Climbing Stairs')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Firm' }));
    expect(screen.queryByText('Climbing Stairs')).toBeNull();
  });

  it('says an unknown category is not found instead of showing the first wing', () => {
    renderWithRouter('/memory-rooms/grid/arrayz');

    expect(screen.getByRole('alert').textContent).toContain(
      'No memory room category named “arrayz”',
    );
    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.queryByRole('heading', { level: 1, name: 'Arrays Memory Rooms' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Start Category Walk' })).toBeNull();
  });

  it('switches categories and updates displayed cards', () => {
    renderWithRouter('/memory-rooms/grid/arrays');

    const dpTab = screen.getByRole('button', { name: /Dynamic Programming 1/ });
    fireEvent.click(dpTab);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Dynamic Programming Memory Rooms' }),
    ).toBeTruthy();
    expect(screen.getByText('Climbing Stairs')).toBeTruthy();
    expect(screen.queryByText('Two Sum')).toBeNull();
  });
});

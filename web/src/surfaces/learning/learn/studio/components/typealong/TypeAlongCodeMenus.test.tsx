// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const insights = vi.hoisted(() => ({ allowed: false, planName: 'Pro', request: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: insights.planName,
    requestAccess: insights.request,
  }),
}));
vi.mock('./TypeAlongSectionMap', () => ({
  TypeAlongSectionMap: () => <div>Section map content</div>,
}));
vi.mock('./TypeAlongConcepts', () => ({
  TypeAlongConcepts: () => <div>Concept brief content</div>,
}));
vi.mock('./TypeAlongPatternsBrowser', () => ({
  TypeAlongPatternsBrowser: () => <div>Pattern library content</div>,
}));

import { TypeAlongCodeMenus } from './TypeAlongCodeMenus';

beforeEach(() => {
  insights.allowed = false;
  insights.planName = 'Pro';
  insights.request.mockClear();
});
afterEach(cleanup);

it('prompts for Pro without rendering code guides for a Free viewer', () => {
  render(<TypeAlongCodeMenus sessionId="test" />);
  fireEvent.click(screen.getByRole('button', { name: 'Sections with Pro' }));
  fireEvent.click(screen.getByRole('button', { name: 'Concepts with Pro' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pattern library with Pro' }));
  expect(insights.request).toHaveBeenCalledTimes(3);
  expect(screen.queryByText('Section map content')).toBeNull();
  expect(screen.queryByText('Concept brief content')).toBeNull();
  expect(screen.queryByText('Pattern library content')).toBeNull();
});

it('names the plan the catalog resolved, not a literal Pro', () => {
  insights.planName = 'Starter';
  render(<TypeAlongCodeMenus sessionId="test" />);
  expect(screen.getByRole('button', { name: 'Sections with Starter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Concepts with Starter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pattern library with Starter' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /with Pro/ })).toBeNull();
});

it('opens each guide for a Pro viewer', () => {
  insights.allowed = true;
  render(<TypeAlongCodeMenus sessionId="test" />);
  fireEvent.click(screen.getByRole('button', { name: 'Sections' }));
  expect(screen.getByText('Section map content')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Concepts' }));
  expect(screen.getByText('Concept brief content')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pattern library' }));
  expect(screen.getByText('Pattern library content')).toBeTruthy();
});

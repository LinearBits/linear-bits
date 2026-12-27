/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { closeAiCoachDrawer, openAiCoachDrawer } from '@/store/study/aiCoachDrawerStore';
import { AiCoachDrawerHost } from './AiCoachDrawerHost';

const drawer = vi.hoisted(() => ({ broken: true }));
vi.mock('@/surfaces/learning/learn/ai/AiCoachDrawer', () => ({
  AiCoachDrawer: () => {
    if (drawer.broken) throw new Error('coach crashed');
    return <p>Coach is ready</p>;
  },
}));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

afterEach(() => {
  act(() => closeAiCoachDrawer());
  cleanup();
  vi.restoreAllMocks();
});

it('says so when the coach crashes, and lets the learner try again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<AiCoachDrawerHost disabled={false} />);
  act(() => openAiCoachDrawer());
  expect((await screen.findByRole('alert')).textContent).toContain('AI Coach stopped working');
  drawer.broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Coach is ready')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

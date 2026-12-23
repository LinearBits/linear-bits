// @vitest-environment happy-dom
import { onlineManager, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { memo } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { publishAccountSession } from '@/lib/session/accountSession';
import { queryClient } from './queryClient';
import { connectRuntimeQueries } from './runtimeQueries';

let runtime: AppRuntime;
let disconnect: () => void;

beforeEach(() => {
  runtime = createAppRuntime();
  disconnect = connectRuntimeQueries(runtime);
});
afterEach(() => {
  disconnect();
  act(() => publishAccountSession({ id: null, anonymous: false }));
  onlineManager.setOnline(true);
});

const Probe = memo(function Probe({ read }: { read: () => Promise<string> }) {
  const query = useQuery(
    { queryKey: ['probe'], queryFn: read, staleTime: Infinity },
    runtime.queryClient,
  );
  return <p>{query.isError ? 'failed' : (query.data ?? 'loading')}</p>;
});

it('finishes a read that was in flight when sign-in settled', async () => {
  let release: (value: string) => void = () => {};
  const read = () =>
    new Promise<string>((resolve) => {
      release = resolve;
    });
  render(<Probe read={read} />);
  act(() => publishAccountSession({ id: 'u1', anonymous: false }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
  await act(async () => release('ready'));
  expect(await screen.findByText('ready')).toBeTruthy();
});

it('answers a read while offline instead of loading forever', async () => {
  onlineManager.setOnline(false);
  render(<Probe read={() => Promise.reject(new Error('offline'))} />);
  expect(await screen.findByText('failed')).toBeTruthy();
  await expect(
    queryClient.fetchQuery({ queryKey: ['probe'], queryFn: () => Promise.resolve('local') }),
  ).resolves.toBe('local');
});

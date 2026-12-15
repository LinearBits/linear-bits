/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';
import { useLearnFamilyEnters } from './useLearnFamilyEnters';

function setup() {
  const setRoute = vi.fn();
  const { result } = renderHook(() =>
    useLearnFamilyEnters({
      leaveStudioContext: vi.fn(),
      setActiveTrackId: vi.fn(),
      setActiveCategoryId: vi.fn(),
      setActiveTopicId: vi.fn(),
      setMode: vi.fn(),
      setHubPage: vi.fn(),
      setRoute,
    }),
  );
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  return { enterGames: result.current.enterGames, setRoute, assign };
}

describe('enterGames', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    publishExtensionFlagConfig({ featureFlags: {} }, true);
  });

  it('opens the arcade, or a room by code, with a full-page load', () => {
    const { enterGames, setRoute, assign } = setup();
    enterGames();
    expect(assign).toHaveBeenLastCalledWith(`${location.origin}/games`);
    enterGames(' ABC ');
    expect(assign).toHaveBeenLastCalledWith(`${location.origin}/games/room/ABC`);
    expect(setRoute).not.toHaveBeenCalled();
  });

  it('falls back to the dojo hub while games are off', () => {
    publishExtensionFlagConfig({ featureFlags: { games: false } }, true);
    const { enterGames, setRoute, assign } = setup();
    enterGames('ABC');
    expect(assign).not.toHaveBeenCalled();
    expect(setRoute).toHaveBeenCalledWith('dojo');
  });
});

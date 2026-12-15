/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  getStudioWorkspaceKind,
  seedStudioStage,
  studioStageFromShare,
  writeStudioStageShare,
} from './studioProblemCanvasModel';
import { armStageCarry, setCarriedStage } from '@/store/study/studioStageCarry';
import { shareStateFromSearchParams } from '@/store/navigation/shareState';

describe('studio workspace kind', () => {
  it('keeps the stage workspace when a pattern lesson is selected', () => {
    expect(getStudioWorkspaceKind('overview', 'bfs')).toBe('overview');
    expect(getStudioWorkspaceKind('run', '  mst  ')).toBe('run');
  });

  it('restores the stage workspace when the lesson closes', () => {
    expect(getStudioWorkspaceKind('overview', null)).toBe('overview');
    expect(getStudioWorkspaceKind('run', '   ')).toBe('run');
  });

  it('keeps Understand as the overview composite on phones', () => {
    expect(getStudioWorkspaceKind('overview', null, true)).toBe('overview');
    expect(getStudioWorkspaceKind('practice', null, true)).toBe('run');
    expect(getStudioWorkspaceKind('typing', null, true)).toBe('run');
    expect(getStudioWorkspaceKind('overview', 'bfs', true)).toBe('overview');
  });
});

describe('studio stage share URL', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  it('reads the stage tab from the URL', () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    expect(studioStageFromShare()).toBe('run');
    history.replaceState(null, '', '/learn/studio?item=two-sum');
    expect(studioStageFromShare()).toBe('overview');
  });

  it('writes canonical tabs', () => {
    writeStudioStageShare('run');
    expect(shareStateFromSearchParams(location.search)?.tab).toBe('run');
    expect(location.search).toContain('tab=run');

    writeStudioStageShare('overview');
    expect(location.search).not.toContain('tab=');
    expect(shareStateFromSearchParams(location.search)?.tab).toBeUndefined();
  });

  it('clears guided-typing drill when leaving Run', () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run&drill=type');
    writeStudioStageShare('overview');
    const share = shareStateFromSearchParams(location.search);
    expect(share?.tab).toBeUndefined();
    expect(share?.drill).toBeUndefined();
    expect(location.search).not.toContain('drill=');
  });

  it('skips a no-op rewrite when the URL already matches', () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    const before = location.href;
    writeStudioStageShare('run');
    expect(location.href).toBe(before);
  });
});

describe('studio opening stage', () => {
  beforeEach(() => {
    setCarriedStage(null);
    history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  it('opens the problem book when the URL carries no stage', () => {
    expect(seedStudioStage()).toBe('overview');
  });

  it('opens Run only for an explicit ?tab=run', () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    expect(seedStudioStage()).toBe('run');
    history.replaceState(null, '', '/learn/studio?item=two-sum&drill=type');
    expect(seedStudioStage()).toBe('overview');
  });

  it('lets sequential next/prev carry its stage across the problem change', () => {
    armStageCarry('run');
    expect(seedStudioStage()).toBe('run');
  });

  it('lets the URL override a stale carry', () => {
    armStageCarry('run');
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=overview');
    expect(seedStudioStage()).toBe('overview');
  });
});

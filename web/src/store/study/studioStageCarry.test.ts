import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  armStageCarry,
  clearCarryUnlessArmed,
  getCarriedStage,
  setCarriedStage,
} from './studioStageCarry';

let runtime: AppRuntime;

describe('studioStageCarry', () => {
  beforeEach(() => {
    runtime = createAppRuntime();
  });

  afterEach(() => {
    setCarriedStage(null, runtime);
  });

  it('armStageCarry stashes the stage and arms carry', () => {
    armStageCarry('recall', runtime);
    expect(getCarriedStage(runtime)).toBe('recall');
  });

  it('armStageCarry can store null', () => {
    armStageCarry(null, runtime);
    expect(getCarriedStage(runtime)).toBeNull();
  });

  it('clearCarryUnlessArmed keeps an armed stage for the canvas to seed', () => {
    armStageCarry('recall', runtime);
    clearCarryUnlessArmed(runtime);
    expect(getCarriedStage(runtime)).toBe('recall');
  });

  it('clearCarryUnlessArmed drops leftover carry on non-sequential opens', () => {
    setCarriedStage('run', runtime);
    clearCarryUnlessArmed(runtime);
    expect(getCarriedStage(runtime)).toBeNull();
  });

  it('a second non-sequential open does not revive a consumed arm', () => {
    armStageCarry('assemble', runtime);
    clearCarryUnlessArmed(runtime); // sequential open — keep stage, disarm
    expect(getCarriedStage(runtime)).toBe('assemble');
    clearCarryUnlessArmed(runtime); // browse open — drop leftover
    expect(getCarriedStage(runtime)).toBeNull();
  });

  it('setCarriedStage(null) clears both stage and arm', () => {
    armStageCarry('overview', runtime);
    setCarriedStage(null, runtime);
    expect(getCarriedStage(runtime)).toBeNull();
    clearCarryUnlessArmed(runtime);
    expect(getCarriedStage(runtime)).toBeNull();
  });
});

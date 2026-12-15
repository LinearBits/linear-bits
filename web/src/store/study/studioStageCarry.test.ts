import { afterEach, describe, expect, it } from 'vitest';
import {
  armStageCarry,
  clearCarryUnlessArmed,
  getCarriedStage,
  setCarriedStage,
} from './studioStageCarry';

describe('studioStageCarry', () => {
  afterEach(() => {
    setCarriedStage(null);
  });

  it('armStageCarry stashes the stage and arms carry', () => {
    armStageCarry('recall');
    expect(getCarriedStage()).toBe('recall');
  });

  it('armStageCarry can store null', () => {
    armStageCarry(null);
    expect(getCarriedStage()).toBeNull();
  });

  it('clearCarryUnlessArmed keeps an armed stage for the canvas to seed', () => {
    armStageCarry('recall');
    clearCarryUnlessArmed();
    expect(getCarriedStage()).toBe('recall');
  });

  it('clearCarryUnlessArmed drops leftover carry on non-sequential opens', () => {
    setCarriedStage('run');
    clearCarryUnlessArmed();
    expect(getCarriedStage()).toBeNull();
  });

  it('a second non-sequential open does not revive a consumed arm', () => {
    armStageCarry('assemble');
    clearCarryUnlessArmed(); // sequential open — keep stage, disarm
    expect(getCarriedStage()).toBe('assemble');
    clearCarryUnlessArmed(); // browse open — drop leftover
    expect(getCarriedStage()).toBeNull();
  });

  it('setCarriedStage(null) clears both stage and arm', () => {
    armStageCarry('overview');
    setCarriedStage(null);
    expect(getCarriedStage()).toBeNull();
    clearCarryUnlessArmed();
    expect(getCarriedStage()).toBeNull();
  });
});

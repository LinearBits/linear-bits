import { describe, it, expect } from 'vitest';
import { createInputMachine, processKey } from './vimInput';

describe('vimInput', () => {
  it('emits cardinal motion', () => {
    const r = processKey(createInputMachine(), 'j');
    expect(r.type).toBe('motion');
    if (r.type === 'motion') {
      expect(r.motion.kind).toBe('j');
      expect(r.display).toBe('j');
    }
  });

  it('applies count prefix', () => {
    const partial = processKey(createInputMachine(), '3');
    expect(partial.type).toBe('partial');
    if (partial.type === 'partial') {
      const r = processKey(partial.machine, 'j');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.count).toBe(3);
        expect(r.display).toBe('3j');
      }
    }
  });

  it('completes fx find motion', () => {
    const m = createInputMachine();
    const f = processKey(m, 'f');
    expect(f.type).toBe('partial');
    if (f.type === 'partial') {
      const r = processKey(f.machine, 'x');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.kind).toBe('f');
        expect(r.motion.char).toBe('x');
        expect(r.display).toBe('fx');
      }
    }
  });

  it('parses gg', () => {
    const m = createInputMachine();
    const g1 = processKey(m, 'g');
    expect(g1.type).toBe('partial');
    if (g1.type === 'partial') {
      const r = processKey(g1.machine, 'g');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.kind).toBe('gg');
      }
    }
  });

  it('treats a counted gg as a line jump, gated like nG', () => {
    let m = createInputMachine();
    for (const key of ['3', 'g']) {
      const step = processKey(m, key);
      if (step.type !== 'partial') throw new Error('expected partial');
      m = step.machine;
    }
    const r = processKey(m, 'g');
    expect(r).toMatchObject({ type: 'motion', motion: { kind: 'nG', count: 3 }, display: '3gg' });
  });

  it('parses nG line jump', () => {
    const m = createInputMachine();
    const p = processKey(m, '4');
    expect(p.type).toBe('partial');
    if (p.type === 'partial') {
      const r = processKey(p.machine, 'G');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.kind).toBe('nG');
        expect(r.motion.count).toBe(4);
      }
    }
  });

  it('handles escape reset', () => {
    expect(processKey(createInputMachine(), 'Escape').type).toBe('reset');
  });

  it('completes a pending find with r instead of restarting', () => {
    const f = processKey(createInputMachine(), 'f');
    expect(f.type).toBe('partial');
    if (f.type === 'partial') {
      const r = processKey(f.machine, 'r');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.kind).toBe('f');
        expect(r.motion.char).toBe('r');
      }
    }
  });

  it('completes a pending find with ? instead of toggling the hint', () => {
    const f = processKey(createInputMachine(), 'f');
    expect(f.type).toBe('partial');
    if (f.type === 'partial') {
      const r = processKey(f.machine, '?');
      expect(r.type).toBe('motion');
      if (r.type === 'motion') {
        expect(r.motion.kind).toBe('f');
        expect(r.motion.char).toBe('?');
      }
    }
  });

  it('cancels a pending find on Escape without resetting the run', () => {
    const f = processKey(createInputMachine(), 'f');
    expect(f.type).toBe('partial');
    if (f.type === 'partial') {
      expect(processKey(f.machine, 'Escape').type).toBe('none');
    }
  });
});

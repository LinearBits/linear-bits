import { describe, expect, it } from 'vitest';
import {
  BUILD_MODE_FOR_ALIAS,
  initialBuildModeFor,
  isPanelAlias,
  PANEL_ALIASES,
  PANEL_KIND_ALIASES,
  resolvePanelKind,
} from './panelAliases';

describe('resolvePanelKind', () => {
  it('returns empty for blank input', () => {
    expect(resolvePanelKind(undefined)).toBe('');
    expect(resolvePanelKind(null)).toBe('');
    expect(resolvePanelKind('  ')).toBe('');
  });

  it('passes through canonical kinds unchanged', () => {
    expect(resolvePanelKind('build')).toBe('build');
    expect(resolvePanelKind('run')).toBe('run');
    expect(resolvePanelKind('pattern')).toBe('pattern');
    expect(resolvePanelKind('diff')).toBe('diff');
    expect(resolvePanelKind('mastery')).toBe('mastery');
  });

  it('maps every consolidation alias to its canonical id', () => {
    for (const [from, to] of Object.entries(PANEL_ALIASES)) {
      expect(resolvePanelKind(from)).toBe(to);
    }
  });

  it('moves legacy Type-along panels into Run', () => {
    expect(PANEL_ALIASES.typing).toBe('run');
    expect(resolvePanelKind('typing')).toBe('run');
  });

  it('maps practice spine rename onto Run', () => {
    expect(PANEL_KIND_ALIASES.practice).toBe('run');
    expect(resolvePanelKind('practice')).toBe('run');
  });

  it('routes dead simulate/cases tabs onto real panel bodies', () => {
    expect(PANEL_ALIASES.cases).toBe('problem');
    expect(PANEL_ALIASES.simulate).toBe('viz');
    expect(resolvePanelKind('cases')).toBe('problem');
    expect(resolvePanelKind('simulate')).toBe('viz');
  });

  it('isPanelAlias flags only legacy ids', () => {
    expect(isPanelAlias('recall')).toBe(true);
    expect(isPanelAlias('build')).toBe(false);
    expect(isPanelAlias('problem')).toBe(false);
  });

  it('has no alias that targets another alias', () => {
    for (const canonical of new Set(Object.values(PANEL_KIND_ALIASES))) {
      expect(PANEL_KIND_ALIASES[canonical]).toBeUndefined();
    }
  });

  it('passes Object.prototype-named kinds through as plain strings', () => {
    // `?tab=` and saved board kinds reach these tables; a plain lookup handed
    // back the inherited `Object` function for `constructor`.
    for (const kind of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(resolvePanelKind(kind)).toBe(kind);
      expect(isPanelAlias(kind)).toBe(false);
      expect(initialBuildModeFor(kind)).toBeUndefined();
    }
  });
});

describe('initialBuildModeFor', () => {
  it('maps Structure/Recall spawn kinds to Build tabs', () => {
    expect(initialBuildModeFor('recall')).toBe('implement');
    expect(initialBuildModeFor('reassemble')).toBe('rebuild');
    expect(initialBuildModeFor('assemble')).toBe('rebuild');
    expect(initialBuildModeFor('build')).toBeUndefined();
    expect(initialBuildModeFor('typing')).toBeUndefined();
  });

  it('covers every BUILD_MODE_FOR_ALIAS entry', () => {
    for (const [from, mode] of Object.entries(BUILD_MODE_FOR_ALIAS)) {
      expect(initialBuildModeFor(from)).toBe(mode);
    }
  });
});

// `?tab=` is attacker-controlled and the alias tables are plain objects, so a
// name Object.prototype owns used to "resolve" to a function or an object, which
// share-state normalization then trimmed and threw on during app boot.
describe('inherited object names', () => {
  const PROTOTYPE_KEYS = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'];

  it.each(PROTOTYPE_KEYS)('%s is not a panel alias', (key) => {
    expect(resolvePanelKind(key)).toBe(key);
    expect(resolvePanelKind(`  ${key}  `)).toBe(key);
    expect(isPanelAlias(key)).toBe(false);
    expect(initialBuildModeFor(key)).toBeUndefined();
  });
});

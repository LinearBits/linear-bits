import { describe, expect, it, vi } from 'vitest';
import {
  normalizeRunLang,
  pistonConfigured,
  pistonLanguageConfigured,
  runDisabledReason,
  runEngineFor,
  runnableLang,
  runWarning,
} from './runnerTypes';

describe('normalizeRunLang', () => {
  it('lowercases and trims', () => {
    expect(normalizeRunLang('  Go ')).toBe('go');
    expect(normalizeRunLang('PYTHON')).toBe('python');
  });

  it('maps aliases to canonical ids', () => {
    expect(normalizeRunLang('py')).toBe('python');
    expect(normalizeRunLang('python3')).toBe('python');
    expect(normalizeRunLang('ts')).toBe('typescript');
    expect(normalizeRunLang('js')).toBe('javascript');
    expect(normalizeRunLang('node')).toBe('javascript');
    expect(normalizeRunLang('golang')).toBe('go');
  });

  it('returns empty string for undefined', () => {
    expect(normalizeRunLang()).toBe('');
    expect(normalizeRunLang(undefined)).toBe('');
  });
});

describe('runEngineFor', () => {
  it('routes javascript to the worker engine', () => {
    expect(runEngineFor('javascript')).toBe('worker');
    expect(runEngineFor('js')).toBe('worker');
    expect(runEngineFor('node')).toBe('worker');
  });

  it('routes compiled/server languages to piston only when configured', () => {
    if (pistonConfigured()) {
      expect(runEngineFor('go')).toBe('piston');
      expect(runEngineFor('python')).toBe('piston');
      expect(runEngineFor('java')).toBe('piston');
      expect(runEngineFor('typescript')).toBe('piston');
    } else {
      expect(runEngineFor('go')).toBeNull();
      expect(runEngineFor('python')).toBeNull();
      expect(runEngineFor('java')).toBeNull();
      expect(runEngineFor('typescript')).toBeNull();
    }
  });

  it('returns null for unsupported or missing languages', () => {
    expect(runEngineFor('ruby')).toBeNull();
    expect(runEngineFor('')).toBeNull();
    expect(runEngineFor()).toBeNull();
  });

  it('honors the production Go, Python, and Java allowlist', () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    vi.stubEnv('VITE_PISTON_LANGUAGES', 'go,python,java');
    expect(pistonLanguageConfigured('go')).toBe(true);
    expect(pistonLanguageConfigured('golang')).toBe(true);
    expect(pistonLanguageConfigured('python')).toBe(true);
    expect(pistonLanguageConfigured('java')).toBe(true);
    expect(pistonLanguageConfigured('typescript')).toBe(false);
    expect(runEngineFor('go')).toBe('piston');
    expect(runEngineFor('python')).toBe('piston');
    expect(runEngineFor('java')).toBe('piston');
    expect(runEngineFor('typescript')).toBeNull();
    expect(runDisabledReason('typescript')).toBe(
      'Code execution for TypeScript is unavailable here. You can still edit and study the solution.',
    );
  });
});

describe('runDisabledReason', () => {
  it('explains unavailable execution without exposing deployment setup', () => {
    if (pistonConfigured()) return;
    expect(runDisabledReason('go')).toBe(
      'Code execution for Go is unavailable here. You can still edit and study the solution.',
    );
  });
});

describe('runnableLang', () => {
  it('is true only when an engine exists', () => {
    expect(runnableLang('js')).toBe(true);
    if (pistonConfigured()) {
      expect(runnableLang('go')).toBe(true);
    } else {
      expect(runnableLang('go')).toBe(false);
    }
    expect(runnableLang('haskell')).toBe(false);
    expect(runnableLang()).toBe(false);
  });
});

describe('runWarning', () => {
  it('tips that Go helpers without func main will be harnessed', () => {
    expect(runWarning('package main\n\nfunc twoSum() {}', 'go')).toMatch(/JSON input/);
  });

  it('is silent for Go snippets with func main', () => {
    expect(runWarning('package main\n\nfunc main() {}', 'go')).toBeNull();
  });

  it('tips that Java helpers without static void main will be harnessed', () => {
    expect(runWarning('class Solution { int f() { return 1; } }', 'java')).toMatch(/JSON input/);
  });

  it('is silent for Java snippets with static void main', () => {
    expect(
      runWarning('class Main { public static void main(String[] args) {} }', 'java'),
    ).toBeNull();
  });

  it('returns null for other and non-runnable languages', () => {
    expect(runWarning('print(1)', 'python')).toBeNull();
    expect(runWarning('puts 1', 'ruby')).toBeNull();
    expect(runWarning('console.log(1)')).toBeNull();
  });
});

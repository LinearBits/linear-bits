import { describe, expect, it } from 'vitest';
import { splitSuiteOutcomes, splitSuiteStdout, suiteCaseMarker } from './suiteMarkers';

function stdoutFor(caseOutputs: string[]): string {
  return caseOutputs
    .map((output, index) =>
      [
        suiteCaseMarker(index, 'BEGIN'),
        ...(output === '' ? [] : [output]),
        suiteCaseMarker(index, 'END'),
      ].join('\n'),
    )
    .join('\n');
}

describe('splitSuiteStdout', () => {
  it('splits well-formed suite output into one segment per case', () => {
    expect(splitSuiteStdout(stdoutFor(['[0,1]', 'true', '"abc"']), 3)).toEqual([
      '[0,1]',
      'true',
      '"abc"',
    ]);
  });

  it('keeps student debug prints inside their own case segment', () => {
    const stdout = stdoutFor(['debug: visiting node 3\n[0,1]', '7']);
    expect(splitSuiteStdout(stdout, 2)).toEqual(['debug: visiting node 3\n[0,1]', '7']);
  });

  it('returns an empty segment for a case that printed nothing', () => {
    expect(splitSuiteStdout(stdoutFor(['', '5']), 2)).toEqual(['', '5']);
  });

  it('ignores output outside marker pairs (e.g. Go init prints)', () => {
    const stdout = `bootstrap noise\n${stdoutFor(['1'])}\ntrailing noise`;
    expect(splitSuiteStdout(stdout, 1)).toEqual(['1']);
  });

  it('handles CRLF line endings', () => {
    const stdout = stdoutFor(['42', '[1]']).replace(/\n/g, '\r\n');
    expect(splitSuiteStdout(stdout, 2)).toEqual(['42', '[1]']);
  });

  it('returns null when a runtime panic cuts the run short mid-suite', () => {
    const truncated = [
      suiteCaseMarker(0, 'BEGIN'),
      '[0,1]',
      suiteCaseMarker(0, 'END'),
      suiteCaseMarker(1, 'BEGIN'),
      'panic: runtime error: index out of range',
    ].join('\n');
    expect(splitSuiteStdout(truncated, 3)).toBeNull();
  });

  it('returns null when fewer cases than expected are present', () => {
    expect(splitSuiteStdout(stdoutFor(['1']), 2)).toBeNull();
  });

  it('returns null when the student solution forges a marker line', () => {
    const forged = [
      suiteCaseMarker(0, 'BEGIN'),
      suiteCaseMarker(0, 'END'), // student print, closes case 0 early
      '[0,1]',
      suiteCaseMarker(0, 'END'), // real end marker now out of order
      suiteCaseMarker(1, 'BEGIN'),
      '5',
      suiteCaseMarker(1, 'END'),
    ].join('\n');
    expect(splitSuiteStdout(forged, 2)).toBeNull();
  });

  it('returns null on out-of-order or duplicate markers', () => {
    const swapped = [
      suiteCaseMarker(1, 'BEGIN'),
      '5',
      suiteCaseMarker(1, 'END'),
      suiteCaseMarker(0, 'BEGIN'),
      '1',
      suiteCaseMarker(0, 'END'),
    ].join('\n');
    expect(splitSuiteStdout(swapped, 2)).toBeNull();
    const duplicated = `${stdoutFor(['1'])}\n${stdoutFor(['1'])}`;
    expect(splitSuiteStdout(duplicated, 1)).toBeNull();
  });

  it('returns null for empty stdout or a non-positive case count', () => {
    expect(splitSuiteStdout('', 2)).toBeNull();
    expect(splitSuiteStdout(stdoutFor(['1']), 0)).toBeNull();
  });

  it('flags per-case :ERROR>>> markers as crashed in splitSuiteOutcomes and rejects them in splitSuiteStdout', () => {
    const crashedStdout = [
      suiteCaseMarker(0, 'BEGIN'),
      '[0,1]',
      'Traceback (most recent call last):',
      'RuntimeError: boom',
      suiteCaseMarker(0, 'ERROR'),
      suiteCaseMarker(1, 'BEGIN'),
      '[1,2]',
      suiteCaseMarker(1, 'END'),
    ].join('\n');
    expect(splitSuiteStdout(crashedStdout, 2)).toBeNull();
    expect(splitSuiteOutcomes(crashedStdout, 2)).toEqual([
      {
        stdout: '[0,1]\nTraceback (most recent call last):\nRuntimeError: boom',
        crashed: true,
      },
      { stdout: '[1,2]', crashed: false },
    ]);
  });
});

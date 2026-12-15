import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_BANDS,
  DIFFICULTY_CALIBRATION_STATS,
  DIFFICULTY_SIGNAL_KEYS,
  calibratedDifficulty,
  difficultyDrivers,
  difficultyPopoverLines,
  difficultyProvenanceLine,
  difficultySignalLabel,
  normalizeDifficulty,
} from './difficultyMeta';
import { GENERATED_DIFFICULTY_CALIBRATION } from './_generated/difficultyCalibration';
import { GENERATED_DIFFICULTY_LEVELS } from './_generated/difficultyLevels';
import { canonicalProblemDifficulty } from './difficultyLevel';

describe('difficultyMeta', () => {
  it('normalizes difficulty labels', () => {
    expect(normalizeDifficulty('easy')).toBe('Easy');
    expect(normalizeDifficulty(' Hard ')).toBe('Hard');
    expect(normalizeDifficulty('unknown')).toBeNull();
  });

  it('returns two popover description lines', () => {
    const [lineOne, lineTwo] = difficultyPopoverLines('Medium');
    expect(lineOne).toMatch(/combines ideas/i);
    expect(lineTwo).toMatch(/typical interview depth/i);
  });
});

describe('difficulty calibration', () => {
  it('keeps the catalog level slice identical to the detailed calibration', () => {
    for (const [id, entry] of Object.entries(GENERATED_DIFFICULTY_CALIBRATION)) {
      expect(GENERATED_DIFFICULTY_LEVELS[id]).toBe(entry.level);
      expect(canonicalProblemDifficulty({ id }, undefined)).toBe(entry.level);
    }
  });

  it('never overwrites an authored rating', () => {
    for (const entry of Object.values(GENERATED_DIFFICULTY_CALIBRATION)) {
      if (entry.source !== 'authored') continue;
      // Authored ratings are exactly the non-default imports, so a calibrated
      // "Medium" can never be one of them.
      expect(entry.level).not.toBe('Medium');
    }
  });

  it('reproduces most authored ratings and inverts none of them', () => {
    // The authored Easy/Hard problems are held out and the model is scored on
    // them. An inversion (authored Easy called Hard, or the reverse) is the
    // failure that would actually mislead a learner, so it must stay at zero.
    //
    // Scored here from the artifact rather than trusting the generator's own
    // tally: every authored entry still carries the score the model gave it, so
    // re-banding it reproduces the prediction independently. A generator that
    // miscounted would otherwise ship a green gate.
    const authored = Object.values(GENERATED_DIFFICULTY_CALIBRATION).filter(
      (entry) => entry.source === 'authored',
    );
    const predicted = authored.map((entry) => ({
      actual: entry.level,
      model:
        entry.score <= DIFFICULTY_BANDS.easyAtOrBelow
          ? 'Easy'
          : entry.score >= DIFFICULTY_BANDS.hardAtOrAbove
            ? 'Hard'
            : 'Medium',
    }));
    const inversions = predicted.filter(
      (row) => row.model !== 'Medium' && row.model !== row.actual,
    ).length;
    const agreement = predicted.filter((row) => row.model === row.actual).length / authored.length;

    expect(authored.length).toBe(DIFFICULTY_CALIBRATION_STATS.authored);
    expect(inversions).toBe(0);
    expect(agreement).toBeGreaterThanOrEqual(0.7);
    // …and the published stats must not overstate what the artifact shows.
    expect(DIFFICULTY_CALIBRATION_STATS.inversions).toBe(inversions);
    expect(DIFFICULTY_CALIBRATION_STATS.agreement).toBeCloseTo(agreement, 2);
  });

  it('produces a three-tier spread rather than one dominant tier', () => {
    const { distribution, problems } = DIFFICULTY_CALIBRATION_STATS;
    for (const level of ['Easy', 'Medium', 'Hard'] as const) {
      expect(distribution[level] / problems).toBeGreaterThan(0.1);
      expect(distribution[level] / problems).toBeLessThan(0.7);
    }
  });

  it('bands every derived score consistently with the published cut-points', () => {
    for (const entry of Object.values(GENERATED_DIFFICULTY_CALIBRATION)) {
      if (entry.source !== 'derived') continue;
      const sum = DIFFICULTY_SIGNAL_KEYS.reduce((total, key) => total + entry.signals[key], 0);
      expect(sum).toBe(entry.score);
      if (entry.level === 'Easy') {
        expect(entry.score).toBeLessThanOrEqual(DIFFICULTY_BANDS.easyAtOrBelow);
      }
      if (entry.level === 'Hard') {
        expect(entry.score).toBeGreaterThanOrEqual(DIFFICULTY_BANDS.hardAtOrAbove);
      }
    }
  });

  it('resolves by pluginId, then by item id, and returns null for strangers', () => {
    expect(calibratedDifficulty({ id: 'x', pluginId: 'two-sum-sorted' })?.level).toBe('Medium');
    expect(calibratedDifficulty({ id: 'two-sum-sorted' })?.level).toBe('Medium');
    expect(calibratedDifficulty({ id: 'not-a-real-problem' })).toBeNull();
    expect(calibratedDifficulty(undefined)).toBeNull();
    expect(calibratedDifficulty({ id: 'constructor' })).toBeNull();
    expect(calibratedDifficulty({ id: 'x', pluginId: 'toString' })).toBeNull();
  });

  it('explains provenance and lists only the signals that moved a derived rating', () => {
    const derived = Object.entries(GENERATED_DIFFICULTY_CALIBRATION).find(
      ([, entry]) => entry.source === 'derived',
    )!;
    const calibration = calibratedDifficulty({ id: derived[0] });
    expect(difficultyProvenanceLine(calibration)).toMatch(/estimated here/i);
    // The sentence names the signals, so it must name all of them.
    for (const key of DIFFICULTY_SIGNAL_KEYS) {
      expect(difficultyProvenanceLine(calibration)!.toLowerCase()).toContain(
        difficultySignalLabel(key).toLowerCase(),
      );
    }
    for (const driver of difficultyDrivers(calibration)) {
      expect(driver.weight).not.toBe(0);
      expect(driver.label).toBe(difficultySignalLabel(driver.key));
    }
  });

  it('shows no derivation for an authored rating', () => {
    const authored = Object.entries(GENERATED_DIFFICULTY_CALIBRATION).find(
      ([, entry]) => entry.source === 'authored',
    )!;
    const calibration = calibratedDifficulty({ id: authored[0] });
    expect(difficultyProvenanceLine(calibration)).toMatch(/rated by the source/i);
    // The claim is only that the source carried it — never that a human typed
    // it here, which the data cannot show (34 of the 43 come from the upstream
    // problem manifest).
    expect(difficultyProvenanceLine(calibration)).not.toMatch(/by hand/i);
    expect(difficultyDrivers(calibration)).toEqual([]);
  });

  it('shows no derivation for a reviewed rating and says who set it', () => {
    const reviewed = {
      level: 'Hard' as const,
      source: 'reviewed' as const,
      score: 0,
      signals: Object.fromEntries(DIFFICULTY_SIGNAL_KEYS.map((key) => [key, 1])) as Record<
        (typeof DIFFICULTY_SIGNAL_KEYS)[number],
        number
      >,
    };
    expect(difficultyProvenanceLine(reviewed)).toMatch(/reviewed by hand/i);
    expect(difficultyDrivers(reviewed)).toEqual([]);
  });

  it('keeps every reviewed level out of the held-out agreement score', () => {
    const reviewed = Object.values(GENERATED_DIFFICULTY_CALIBRATION).filter(
      (entry) => entry.source === 'reviewed',
    ).length;
    const { authored, derived, problems } = DIFFICULTY_CALIBRATION_STATS;
    expect(DIFFICULTY_CALIBRATION_STATS.reviewed).toBe(reviewed);
    expect(reviewed + authored + derived).toBe(problems);
  });

  it('returns nothing to render when there is no calibration', () => {
    expect(difficultyProvenanceLine(null)).toBeNull();
    expect(difficultyDrivers(null)).toEqual([]);
  });
});

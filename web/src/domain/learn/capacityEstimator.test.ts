import { describe, expect, it } from 'vitest';
import {
  CAPACITY_PRESETS,
  estimateSystemCapacity,
  formatCapacityMarkdown,
} from './capacityEstimator';

describe('capacityEstimator', () => {
  it('calculates consistent QPS, storage, cache, and bandwidth metrics', () => {
    const urlShortener = CAPACITY_PRESETS[0]!;
    const res = estimateSystemCapacity(urlShortener);
    expect(res.writeQps).toBeGreaterThan(1000);
    expect(res.readQps).toBeCloseTo(res.writeQps * urlShortener.readToWriteRatio, 1);
    expect(res.peakReadQps).toBeCloseTo(res.readQps * urlShortener.peakMultiplier, 1);
    expect(res.totalRetentionTb).toBeCloseTo(res.yearlyStorageTb * urlShortener.retentionYears, 4);
    expect(res.architectureNotes.length).toBeGreaterThan(0);

    const md = formatCapacityMarkdown(urlShortener.name, urlShortener, res);
    expect(md).toContain('# Capacity Estimate — URL Shortener');
    expect(md).toContain('Hot Cache');
  });
});

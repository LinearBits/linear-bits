// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseLearnTabFromHash, useLearnTab } from './useLearnTab';

describe('useLearnTab', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  describe('parseLearnTabFromHash', () => {
    it('defaults to overview for empty or unknown hash', () => {
      expect(parseLearnTabFromHash('')).toBe('overview');
      expect(parseLearnTabFromHash('#')).toBe('overview');
      expect(parseLearnTabFromHash('#unknown')).toBe('overview');
    });

    it('parses collaboration aliases', () => {
      expect(parseLearnTabFromHash('#collaboration')).toBe('collaboration');
      expect(parseLearnTabFromHash('#boards')).toBe('collaboration');
      expect(parseLearnTabFromHash('#interviews')).toBe('collaboration');
      expect(parseLearnTabFromHash('#collaboration/room-123')).toBe('collaboration');
    });

    it('parses scheduling aliases', () => {
      expect(parseLearnTabFromHash('#scheduling')).toBe('scheduling');
      expect(parseLearnTabFromHash('#calendly')).toBe('scheduling');
      expect(parseLearnTabFromHash('#bookings')).toBe('scheduling');
      expect(parseLearnTabFromHash('#availability')).toBe('scheduling');
      expect(parseLearnTabFromHash('#calendars')).toBe('scheduling');
      expect(parseLearnTabFromHash('#scheduling/calendars')).toBe('scheduling');
    });

    it('parses certifications aliases', () => {
      expect(parseLearnTabFromHash('#certifications')).toBe('certifications');
      expect(parseLearnTabFromHash('#certificates')).toBe('certifications');
      expect(parseLearnTabFromHash('#credentials')).toBe('certifications');
    });

    it('parses scratch aliases', () => {
      expect(parseLearnTabFromHash('#scratch')).toBe('scratch');
      expect(parseLearnTabFromHash('#my-scratch')).toBe('scratch');
      expect(parseLearnTabFromHash('#scratch/note')).toBe('scratch');
    });
  });

  describe('hook behavior', () => {
    it('initializes from current location hash', () => {
      window.location.hash = '#collaboration';
      const { result } = renderHook(() => useLearnTab());
      expect(result.current.activeTab).toBe('collaboration');
    });

    it('selectTab updates activeTab and updates location hash', () => {
      const { result } = renderHook(() => useLearnTab());
      expect(result.current.activeTab).toBe('overview');

      act(() => {
        result.current.selectTab('scheduling');
      });

      expect(result.current.activeTab).toBe('scheduling');
      expect(window.location.hash).toBe('#scheduling');
    });

    it('reacts to window hashchange events', () => {
      const { result } = renderHook(() => useLearnTab());
      expect(result.current.activeTab).toBe('overview');

      act(() => {
        window.location.hash = '#certifications';
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });

      expect(result.current.activeTab).toBe('certifications');
    });
  });
});

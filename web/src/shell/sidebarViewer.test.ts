// @vitest-environment happy-dom

import { createElement, type ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { useCompanyPage } from './companyPage';
import { useLearnMapPresence } from './learnMapPresence';
import {
  isErpCanvasPath,
  isHiddenSidebarRoute,
  isImmersiveRailSurface,
  isJobsResumeEditorPath,
  isMemoryStagePath,
  isSidebarFreeSurface,
  isUnifiedErpRailSurface,
  useErpGuestPage,
  useErpPublicPage,
  useHiddenSidebarSurface,
  useJobsLandingPage,
  useJobsPublicPage,
  useJobsSharedResumePage,
  useSidebarCarriesMap,
} from './sidebarViewer';

const nav = vi.hoisted(() => ({ route: 'learn' as string }));
const viewer = vi.hoisted(() => ({ present: true }));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ route: nav.route, canvasVariant: 'plain' }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => (viewer.present ? { isAnonymous: false } : null),
}));

afterEach(() => {
  nav.route = 'learn';
  viewer.present = true;
  window.history.replaceState(null, '', '/');
});

describe('global sidebar placement', () => {
  it('hides the learner sidebar for both interview canvas entries', () => {
    expect(isSidebarFreeSurface('interview', 'interview')).toBe(true);
    expect(isSidebarFreeSurface('workspace', 'interview')).toBe(true);
  });

  it('restores the sidebar for an ordinary workspace canvas', () => {
    expect(isSidebarFreeSurface('workspace', 'plain')).toBe(false);
  });

  it('auto-collapses the 48px hover-expand rail on mid-density immersive surfaces', () => {
    for (const route of ['dojo', 'articles', 'scratch', 'animation-hub', 'learn-memory'] as const) {
      expect(isUnifiedErpRailSurface(route, 'plain', null)).toBe(true);
      expect(isImmersiveRailSurface(route)).toBe(true);
    }
    expect(isImmersiveRailSurface('learn')).toBe(false);
    expect(isImmersiveRailSurface('jobs')).toBe(false);
  });

  it('hides the persistent rail to 0px on Tier 1 full-canvas and inner-sidebar pages', () => {
    for (const route of ['tech', 'experiments', 'games'] as const) {
      expect(isUnifiedErpRailSurface(route, 'plain', null)).toBe(true);
      expect(isHiddenSidebarRoute(route)).toBe(true);
    }
    expect(isUnifiedErpRailSurface('pricing', 'plain', null)).toBe(false);
    expect(isJobsResumeEditorPath('/jobs/resumes', '?view=editor&resume=r1')).toBe(true);
    expect(isJobsResumeEditorPath('/jobs/resumes', '?view=directory')).toBe(false);
    expect(isErpCanvasPath('/erp/workflow/canvas/wf-1')).toBe(true);
    expect(isErpCanvasPath('/erp/workflow/logic-studio')).toBe(false);
    expect(isErpCanvasPath('/erp/sales')).toBe(false);
    expect(isMemoryStagePath('/learn/memory/worlds/big-o-city')).toBe(true);
    expect(isMemoryStagePath('/learn/memory/rooms/two-sum')).toBe(true);
    expect(isMemoryStagePath('/learn/memory/rooms')).toBe(false);
    expect(isMemoryStagePath('/learn/memory/recall')).toBe(false);
  });

  it('reacts to runtime hidden sidebar views (open coding problem, resume editor, ERP canvas)', () => {
    const { result, rerender } = renderHook(
      ({ route, problemFocused }) => useHiddenSidebarSurface(route, problemFocused),
      { initialProps: { route: 'workspace' as const, problemFocused: false } },
    );
    expect(result.current).toBe(false);
    rerender({ route: 'workspace', problemFocused: true });
    expect(result.current).toBe(true);
  });

  it('shows the workspace rail on Practice Plans and keeps the public landing rail-free', () => {
    expect(isUnifiedErpRailSurface('plans', 'plain', null)).toBe(true);
    expect(isImmersiveRailSurface('plans')).toBe(false);
    expect(isUnifiedErpRailSurface('home', 'plain', null)).toBe(false);
  });
});

describe('useErpPublicPage', () => {
  it('keeps what a company shows its customers outside ERP workspace chrome', () => {
    const { result } = renderHook(() => ({
      page: useErpPublicPage('erp'),
      company: useCompanyPage(),
    }));
    for (const path of [
      '/erp/book/abcdefghijkl',
      '/erp/shared',
      '/erp/my/abcdefghijkl/',
      '/erp/order/abcdefghijkl',
      '/erp/order/status',
    ]) {
      act(() => pushAppUrl(path));
      expect(result.current).toEqual({ page: true, company: true });
    }
    for (const path of [
      '/erp/bookings/online',
      '/erp/sales/shared',
      '/erp/mystery',
      '/erp/orders',
      '/book/a',
    ]) {
      act(() => pushAppUrl(path));
      expect(result.current).toEqual({ page: false, company: false });
    }
  });

  it('keeps the page behind the link in a campaign mail outside site chrome', () => {
    window.history.replaceState(null, '', '/erp/stop-emails#secret');
    const { result } = renderHook(() => ({
      page: useErpPublicPage('erp'),
      company: useCompanyPage(),
    }));
    expect(result.current).toEqual({ page: true, company: true });
  });

  it('keeps ERP guest and invite flows outside ERP workspace chrome', () => {
    const { result } = renderHook(() => ({
      page: useErpPublicPage('erp'),
      guest: useErpGuestPage('erp'),
      company: useCompanyPage(),
    }));
    for (const path of [
      '/erp/interview/tok-1',
      '/erp/accept-invite',
      '/erp/onboarding',
      '/erp/customer-signup',
    ]) {
      act(() => pushAppUrl(path));
      expect(result.current, path).toEqual({ page: true, guest: true, company: false });
    }
    act(() => pushAppUrl('/erp/site'));
    expect(result.current).toEqual({ page: true, guest: false, company: false });
  });

  it('keeps both shared workflow routes outside ERP workspace chrome', () => {
    window.history.replaceState(null, '', '/erp/workflow/share/guest-token');
    const { result } = renderHook(() => useErpPublicPage('erp'));
    expect(result.current).toBe(true);

    act(() => pushAppUrl('/erp/workflow/shared/guest-token'));
    expect(result.current).toBe(true);

    act(() => pushAppUrl('/erp/workflow/canvas/workflow-id'));
    expect(result.current).toBe(false);
  });
});

describe('useJobsPublicPage', () => {
  it('names the public Jobs pages and follows app URL writes', () => {
    window.history.replaceState(null, '', '/jobs/r/abcdefghij12');
    const { result } = renderHook(() => useJobsPublicPage('jobs'));
    expect(result.current).toBe(true);
    act(() => pushAppUrl('/jobs/search'));
    expect(result.current).toBe(false);
    act(() => pushAppUrl('/jobs/legal/browser-extension-privacy'));
    expect(result.current).toBe(true);
  });

  it('distinguishes Jobs landing pages and shared résumés from extension docs', () => {
    const { result } = renderHook(() => ({
      landing: useJobsLandingPage('jobs'),
      shared: useJobsSharedResumePage('jobs'),
    }));
    act(() => pushAppUrl('/jobs/overview'));
    expect(result.current).toEqual({ landing: true, shared: false });
    act(() => pushAppUrl('/jobs/r/abcdefghij12'));
    expect(result.current).toEqual({ landing: false, shared: true });
    act(() => pushAppUrl('/jobs/legal/browser-extension-privacy'));
    expect(result.current).toEqual({ landing: false, shared: false });
  });

  it('answers false off the Jobs route', () => {
    window.history.replaceState(null, '', '/jobs/support/browser-extension');
    const { result } = renderHook(() => useJobsPublicPage('learn'));
    expect(result.current).toBe(false);
  });
});

describe('useSidebarCarriesMap', () => {
  function MapCopy() {
    useLearnMapPresence();
    return null;
  }

  it("is true only while Learn's map is mounted on a Learn route", () => {
    const runtime = createTestRuntime();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(RuntimeProvider, { runtime, children });
    const { result } = renderHook(() => useSidebarCarriesMap(), { wrapper });
    expect(result.current).toBe(false);

    const map = render(createElement(MapCopy), { wrapper });
    expect(result.current).toBe(true);

    nav.route = 'jobs';
    const { result: onJobs } = renderHook(() => useSidebarCarriesMap(), { wrapper });
    expect(onJobs.current).toBe(false);

    map.unmount();
    nav.route = 'learn';
    const { result: afterUnmount } = renderHook(() => useSidebarCarriesMap(), { wrapper });
    expect(afterUnmount.current).toBe(false);
  });

  it('is false outside an AuthProvider', () => {
    viewer.present = false;
    render(createElement(MapCopy));
    const { result } = renderHook(() => useSidebarCarriesMap());
    expect(result.current).toBe(false);
  });
});

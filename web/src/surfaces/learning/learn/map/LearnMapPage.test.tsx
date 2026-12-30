/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pushAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { readMapRootView } from '@/lib/navigation/learnMapRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';

const experimentsAccess = vi.hoisted(() => ({ enabled: true }));
const billingHold = vi.hoisted(() => ({ signedIn: false, unread: false }));
const catalogState = vi.hoisted(() => ({
  source: 'api' as const,
  loading: false,
  error: null as string | null,
  refresh: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    billingHold.signedIn ? { profile: { id: 'learner-1' }, isAnonymous: false } : null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billingHold.unread ? { me: null, meError: false } : actual.useOptionalEntitlements(),
  };
});
const requestDataStructureTopicIntro = vi.hoisted(() => vi.fn());
const atlasProps = vi.hoisted(() => vi.fn((_props: { labs?: unknown }) => undefined));

const catalogCourses = vi.hoisted(() => ({ withGreedy: false, withPatterns: false }));
vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => {
    const courses = [
      { id: 'graphs', title: 'Graphs', summary: '', icon: '', topics: [] },
      ...(catalogCourses.withGreedy
        ? [{ id: 'greedy', title: 'Greedy', summary: '', icon: '', topics: [] }]
        : []),
      // The static taxonomy files pointer-memory-class under the
      // Patterns and Two-Pointer are separate topic syllabi within Algorithms.
      ...(catalogCourses.withPatterns
        ? [
            { id: 'algorithm-patterns', title: 'Patterns', summary: '', icon: '', topics: [] },
            { id: 'pointer-memory-class', title: 'Pointers', summary: '', icon: '', topics: [] },
          ]
        : []),
    ];
    return {
      catalog: { courses, getCourse: (id: string) => courses.find((c) => c.id === id) },
      ...catalogState,
    };
  },
}));
vi.mock('@/store/workspace', () => {
  const workspace = {
    enterLearn: vi.fn(),
    enterBrowse: vi.fn(),
    enterExperiments: vi.fn(),
    openProblemFromMap: vi.fn(),
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});
vi.mock('./CourseAtlas', () => ({
  CourseAtlas: (props: { labs?: unknown; onOpenCourse: (id: string) => void }) => {
    useAppSearch();
    atlasProps(props);
    return (
      <>
        <div data-testid="map-scope">{`atlas:${readMapRootView()}`}</div>
        <button
          tabIndex={0}
          type="button"
          data-testid="reopen-course"
          onClick={() => props.onOpenCourse('graphs')}
        >
          Open course
        </button>
      </>
    );
  },
}));
vi.mock('@/surfaces/learning/learn/courses/CourseSyllabus', () => ({
  CourseSyllabus: ({
    course,
    backLabel,
    onBack,
    onOpenCard,
    courseTopics,
    onOpenTopic,
  }: {
    course: { id: string };
    backLabel: string;
    onBack: () => void;
    onOpenCard: (card: { variant: string; refId: string }) => void;
    courseTopics?: { id: string }[];
    onOpenTopic?: (id: string) => void;
  }) => (
    <>
      <div data-testid="map-scope">{`syllabus:${course.id}`}</div>
      <button tabIndex={0} type="button" onClick={onBack}>
        {backLabel}
      </button>
      <button
        tabIndex={0}
        type="button"
        data-testid="reopen-course"
        onClick={() => onOpenCard({ variant: 'course', refId: course.id })}
      >
        Reopen course
      </button>
      {courseTopics?.map((topic) => (
        <button tabIndex={0} key={topic.id} type="button" onClick={() => onOpenTopic?.(topic.id)}>
          {`topic:${topic.id}`}
        </button>
      ))}
    </>
  ),
}));
vi.mock('@/surfaces/learning/learn/courses/CourseTopicsPage', () => ({
  CourseTopicsPage: ({
    course,
    backLabel,
    onBack,
    onOpenTopic,
  }: {
    course: { id: string; topics?: { id: string }[] };
    backLabel: string;
    onBack: () => void;
    onOpenTopic: (id: string) => void;
  }) => (
    <>
      <div data-testid="map-scope">{`topics:${course.id}:${(course.topics ?? []).map((t) => t.id).join(',')}`}</div>
      <button tabIndex={0} type="button" onClick={onBack}>
        {backLabel}
      </button>
      <button
        tabIndex={0}
        type="button"
        data-testid="open-topic"
        onClick={() => onOpenTopic('graphs')}
      >
        Open topic
      </button>
    </>
  ),
}));
vi.mock('./courseGraph', () => ({
  buildCourseGraph: () => ({ nodes: [], edges: [], beaconNodeId: null }),
  courseProgress: () => 0,
}));
vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({ OrbitButton: () => null }));
vi.mock('@/surfaces/learning/learn/data-structures/dataStructureTopicIntroRequest', () => ({
  requestDataStructureTopicIntro,
  reopenDataStructureTopicIntroIfUnchanged: (alreadyActive: boolean, courseId: string) => {
    if (alreadyActive) requestDataStructureTopicIntro(courseId);
  },
  REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT: 'linear-pad:reopen-ds-topic-intro',
}));
vi.mock('@/surfaces/learning/learn/data-structures/DataStructureTopicIntroDialog', () => ({
  DataStructureTopicIntroDialog: () => null,
}));
vi.mock('./labsCourse', () => ({
  LABS: [{ id: 'tokenizers', title: 'Tokenizer Laboratory', subtitle: '', icon: '', meta: '' }],
}));
vi.mock('./useMapGraphInputs', () => ({ useMapGraphInputs: () => ({}) }));
vi.mock('@/surfaces/learning/learn/studio/chrome/StudioTopBar', () => ({
  StudioTopBar: () => null,
}));
vi.mock('@/lib/featureFlags/experimentsAccess', () => ({
  isExperimentsEnabled: () => experimentsAccess.enabled,
}));

import type { Course } from '@/content/types';
import { freeCourseRoomItem, LearnMapPage, readMapCourseId } from './LearnMapPage';

afterEach(() => {
  cleanup();
  experimentsAccess.enabled = true;
  billingHold.signedIn = false;
  billingHold.unread = false;
  catalogState.loading = false;
  catalogState.error = null;
  catalogState.refresh.mockClear();
  atlasProps.mockClear();
  localStorage.clear();
  catalogCourses.withGreedy = false;
  catalogCourses.withPatterns = false;
  requestDataStructureTopicIntro.mockClear();
});

describe('LearnMapPage routing', () => {
  it('pops back to the atlas from a course entry restored by Forward or a remount', async () => {
    window.history.replaceState(null, '', '/learn/map');
    const page = render(<LearnMapPage />);
    fireEvent.click(await screen.findByTestId('reopen-course'));
    expect(location.pathname).toBe('/learn/map/graphs');
    const courseEntry = history.state;
    act(() => {
      replaceAppUrl('/learn/map', null);
      replaceAppUrl('/learn/map/graphs', courseEntry);
    });
    page.unmount();
    render(<LearnMapPage />);
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});
    try {
      const control = screen.getByRole('button', { name: 'All courses' });
      fireEvent.click(control);
      fireEvent.click(control);
      expect(go).toHaveBeenCalledExactlyOnceWith(-1);
      expect(location.pathname).toBe('/learn/map/graphs');
    } finally {
      go.mockRestore();
    }
  });

  it('waits for the catalog before declaring a course missing and lets an outage be retried', () => {
    window.history.replaceState(null, '', '/learn/map/late-course');
    catalogState.loading = true;
    const page = render(<LearnMapPage />);
    expect(screen.getByText('Loading course map…')).toBeTruthy();
    expect(screen.queryByText('This course map does not exist.')).toBeNull();

    catalogState.loading = false;
    catalogState.error = 'connection failed';
    page.rerender(<LearnMapPage />);
    expect(screen.getByText('Could not load this course map.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(catalogState.refresh).toHaveBeenCalledOnce();

    catalogState.error = null;
    page.rerender(<LearnMapPage />);
    expect(screen.getByText('This course map does not exist.')).toBeTruthy();
  });

  it('does not price the atlas while the plan has not loaded', () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    window.history.replaceState(null, '', '/learn/map');
    render(<LearnMapPage />);
    expect(screen.getByText('Checking your plan…')).toBeTruthy();
    expect(screen.queryByText(/token opens|Pro uses no tokens/)).toBeNull();
  });

  it('tolerates malformed encoded course ids', () => {
    window.history.replaceState(null, '', '/learn/map/%E0%A4%A');
    expect(readMapCourseId()).toBe('%E0%A4%A');
  });

  it.each(['/learn/map/graphs/extra', '/learn/map//graphs'])(
    'renders not found for malformed course path %s',
    (pathname) => {
      window.history.replaceState(null, '', pathname);
      render(<LearnMapPage />);

      expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
      expect(screen.queryByTestId('map-scope')).toBeNull();
    },
  );

  it('tracks programmatic URL writes while the map route stays mounted', () => {
    window.history.replaceState(null, '', '/learn/map');
    render(<LearnMapPage />);
    expect(screen.getByTestId('map-scope').textContent).toBe('atlas:courses');

    act(() => pushAppUrl('/learn/map/graphs'));
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');

    act(() => pushAppUrl('/learn/map?view=flowchart'));
    expect(screen.getByTestId('map-scope').textContent).toBe('atlas:flowchart');

    act(() => pushAppUrl('/learn/map'));
    expect(screen.getByTestId('map-scope').textContent).toBe('atlas:courses');
  });

  it('reopens the memory room when the open course is selected again', () => {
    window.history.replaceState(null, '', '/learn/map/graphs');
    render(<LearnMapPage />);
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');

    fireEvent.click(screen.getByTestId('reopen-course'));
    expect(requestDataStructureTopicIntro).toHaveBeenCalledWith('graphs');
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');
  });

  it('opens every course as the one syllabus page, with no board to switch to', () => {
    window.history.replaceState(null, '', '/learn/map/graphs');
    render(<LearnMapPage />);
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');
    expect(screen.queryByRole('button', { name: 'Board' })).toBeNull();
  });

  it('renders the not-found surface for an unknown course id', () => {
    window.history.replaceState(null, '', '/learn/map/invalid-sentinel');
    render(<LearnMapPage />);

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.getByText('This course map does not exist.')).toBeTruthy();
    expect(screen.queryByTestId('map-scope')).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,nofollow',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
  });

  it('omits experiment lab territories from the atlas outside local development', () => {
    experimentsAccess.enabled = false;
    window.history.replaceState(null, '', '/learn/map');
    render(<LearnMapPage />);

    expect(atlasProps).toHaveBeenCalled();
    expect(atlasProps.mock.calls[0]?.[0].labs).toEqual([]);
  });

  it('loads lab territories into the dev atlas through a dynamic import', async () => {
    window.history.replaceState(null, '', '/learn/map');
    render(<LearnMapPage />);

    await waitFor(() =>
      expect(atlasProps.mock.lastCall?.[0].labs).toEqual([
        expect.objectContaining({ id: 'tokenizers' }),
      ]),
    );
    // labsCourse maps the data structure memory hub specs at module load; a
    // static import keeps those calls and the specs chunk in production.
    const source = readFileSync('src/surfaces/learning/learn/map/LearnMapPage.tsx', 'utf8');
    expect(source).not.toMatch(/from '\.\/labsCourse'/);
  });
});

describe('LearnMapPage courses and topics', () => {
  it('opens a multi-topic track as a course page listing its topics', async () => {
    catalogCourses.withGreedy = true;
    window.history.replaceState(null, '', '/learn/map/algorithms');
    render(<LearnMapPage />);
    await waitFor(() =>
      expect(screen.getByTestId('map-scope').textContent).toBe('topics:algorithms:graphs,greedy'),
    );
  });

  it('returns from a topic to the course page it was opened from', async () => {
    catalogCourses.withGreedy = true;
    window.history.replaceState(null, '', '/learn/map/algorithms');
    render(<LearnMapPage />);
    fireEvent.click(await screen.findByTestId('open-topic'));
    expect(location.pathname).toBe('/learn/map/graphs');
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Algorithms' }));
      expect(go).toHaveBeenCalledExactlyOnceWith(-1);
    } finally {
      go.mockRestore();
    }
  });

  it('sends a deep-linked topic back to its course page', async () => {
    catalogCourses.withGreedy = true;
    window.history.replaceState(null, '', '/learn/map/graphs');
    render(<LearnMapPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Algorithms' }));
    expect(location.pathname).toBe('/learn/map/algorithms');
    await waitFor(() =>
      expect(screen.getByTestId('map-scope').textContent).toBe('topics:algorithms:graphs,greedy'),
    );
  });

  it('keeps a one-topic course on its syllabus with the way back to all courses', () => {
    window.history.replaceState(null, '', '/learn/map/graphs');
    render(<LearnMapPage />);
    expect(screen.getByRole('button', { name: 'All courses' })).toBeTruthy();
  });
});

describe('LearnMapPage course and topic edge cases', () => {
  it('waits for the catalog before forwarding a track URL to a topic', () => {
    catalogState.loading = true;
    window.history.replaceState(null, '', '/learn/map/algorithms');
    render(<LearnMapPage />);
    expect(location.pathname).toBe('/learn/map/algorithms');
    expect(screen.getByText('Loading course map…')).toBeTruthy();
  });

  it('forwards a one-topic track URL to its topic', () => {
    window.history.replaceState(null, '', '/learn/map/algorithms');
    render(<LearnMapPage />);
    expect(location.pathname).toBe('/learn/map/graphs');
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:graphs');
  });

  it('keeps the old Pattern syllabus URL and makes Algorithms its parent', () => {
    catalogCourses.withPatterns = true;
    window.history.replaceState(null, '', '/learn/map/algorithm-patterns');
    render(<LearnMapPage />);
    expect(screen.getByTestId('map-scope').textContent).toBe('syllabus:algorithm-patterns');
    expect(screen.getByRole('button', { name: 'Algorithms' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'topic:pointer-memory-class' }));
    expect(location.pathname).toBe('/learn/map/pointer-memory-class');
    fireEvent.click(screen.getByRole('button', { name: 'Algorithms' }));
    expect(location.pathname).toBe('/learn/map/algorithms');
  });

  it('pops back to the course page only once on a double click', async () => {
    catalogCourses.withGreedy = true;
    window.history.replaceState(null, '', '/learn/map/algorithms');
    render(<LearnMapPage />);
    fireEvent.click(await screen.findByTestId('open-topic'));
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});
    try {
      const back = screen.getByRole('button', { name: 'Algorithms' });
      fireEvent.click(back);
      fireEvent.click(back);
      expect(go).toHaveBeenCalledExactlyOnceWith(-1);
    } finally {
      go.mockRestore();
    }
  });
});

describe('freeCourseRoomItem', () => {
  const course = (items: { id: string; pluginId: string; accessTier?: 'pro' }[]) =>
    ({
      id: 'c',
      title: 'C',
      topics: [{ id: 't', title: 'T', items: items.map((item) => ({ ...item, kind: 'problem' })) }],
    }) as unknown as Course;

  it('opens free Easy rooms and honors explicit live Pro tiers', () => {
    expect(
      freeCourseRoomItem(
        course([
          {
            id: 'prep-arrays-two-sum',
            pluginId: 'prep-arrays-two-sum',
          },
        ]),
      ),
    ).toMatchObject({ id: 'prep-arrays-two-sum' });
    expect(
      freeCourseRoomItem(
        course([
          { id: 'prep-arrays-two-sum', pluginId: 'prep-arrays-two-sum', accessTier: 'pro' },
          { id: 'climbing-stairs', pluginId: 'imp-58-climbing-stairs' },
        ]),
      )?.id,
    ).toBe('climbing-stairs');
  });
});

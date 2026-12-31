import { useMemo, type ReactNode } from 'react';
import { Position, type BuiltInEdge } from '@xyflow/react';
import {
  BookOpenIcon,
  BracesIcon,
  ChevronRightIcon,
  CompassIcon,
  FlaskConicalIcon,
  GitForkIcon,
  LayersIcon,
  LibraryIcon,
  SigmaIcon,
} from 'lucide-react';
import type { AtlasLabDef } from '@/domain/learn/courseGraphModel';
import { completionPercent } from '@/lib/utils/completionPercent';
import { countLabel } from '@/lib/utils/plural';
import { CourseGlyph } from '../courses/CourseCards';
import type { CourseSectionShelf } from '../courses/coursesDashboardModel';
import { CourseCanvasGraph, useCourseCanvasColumns, type CourseFlowNode } from './CourseCanvas';

export const DSA_ROADMAP_ID = 'dsa-roadmap';
export const PATTERN_FLOWCHART_ID = 'pattern-flowchart';
export const ROADMAP_DESCRIPTION =
  'Trace prerequisites from Arrays through Trees, Graphs, Dynamic Programming, and System Design.';
export const PATTERN_DESCRIPTION =
  'Identify the right algorithmic pattern from input shape, constraints, and target complexity.';

interface CatalogEntry {
  id: string;
  title: string;
  description: string;
  meta: string;
  icon: ReactNode;
  progress?: number;
  testId: string;
  isLab?: boolean;
}
export interface CatalogGroup {
  id: string;
  label: string;
  entries: CatalogEntry[];
}

export function catalogGroups(
  shelves: readonly CourseSectionShelf[],
  showRoadmap: boolean,
  showPatterns: boolean,
  dsa: { total: number; solved: number; topicCount: number },
  labs: readonly AtlasLabDef[],
): CatalogGroup[] {
  const sections: CatalogGroup[] = shelves.map((shelf) => ({
    id: shelf.id,
    label: shelf.id === 'mathematics' ? 'CS & Math Foundations' : shelf.label,
    entries: shelf.courses.map((course) => ({
      id: course.id,
      title: course.title,
      description: course.summary,
      meta: countLabel(
        course.sections,
        course.topics && course.topics.length > 1 ? 'topic' : 'chapter',
      ),
      icon: <CourseGlyph course={course} size={17} />,
      progress: completionPercent(course.progress, 1),
      testId: 'atlas-rail-course-' + course.id,
    })),
  }));
  if (showRoadmap || showPatterns) {
    const group = sections.find((section) => section.id === 'prep') ?? {
      id: 'maps',
      label: 'Maps & guides',
      entries: [],
    };
    if (group.id === 'maps') sections.unshift(group);
    if (showRoadmap)
      group.entries.unshift({
        id: DSA_ROADMAP_ID,
        title: 'DSA Skill Map',
        description: ROADMAP_DESCRIPTION,
        icon: <CompassIcon size={17} />,
        meta: countLabel(dsa.topicCount, 'topic'),
        progress: completionPercent(dsa.solved, dsa.total),
        testId: 'atlas-rail-dsa-roadmap',
      });
    if (showPatterns)
      group.entries.push({
        id: PATTERN_FLOWCHART_ID,
        title: 'Pattern Flowchart',
        description: PATTERN_DESCRIPTION,
        icon: <GitForkIcon size={17} />,
        meta: 'Interactive guide',
        testId: 'atlas-rail-pattern-flowchart',
      });
  }
  if (labs.length)
    sections.push({
      id: 'labs',
      label: 'Labs',
      entries: labs.map((lab) => ({
        id: lab.id,
        title: lab.title,
        description: lab.subtitle ?? '',
        meta: lab.meta ?? 'Lab',
        icon: <FlaskConicalIcon size={17} />,
        testId: 'atlas-lab-' + lab.id,
        isLab: true,
      })),
    });
  return sections;
}

const groupIcons = {
  prep: LayersIcon,
  languages: BracesIcon,
  mathematics: SigmaIcon,
  labs: FlaskConicalIcon,
};
export function CatalogGraph({
  groups,
  onSelect,
  onOpenLab,
}: {
  groups: readonly CatalogGroup[];
  onSelect: (id: string) => void;
  onOpenLab?: ((id: string) => void) | undefined;
}) {
  const columnsPerRow = useCourseCanvasColumns();
  const graph = useMemo(() => {
    const nodes: CourseFlowNode[] = [];
    const edges: BuiltInEdge[] = [];
    let rowY = 0;
    for (let row = 0; row < groups.length; row += columnsPerRow) {
      const columns = groups.slice(row, row + columnsPerRow);
      columns.forEach((group, column) => {
        const x = column * 306;
        const id = 'section-' + group.id;
        const tone =
          group.id === 'languages' ? 'good' : group.id === 'mathematics' ? 'warn' : 'accent';
        const Icon = groupIcons[group.id as keyof typeof groupIcons] ?? LibraryIcon;
        nodes.push({
          id,
          type: 'courseNode',
          position: { x, y: rowY },
          sourcePosition: Position.Left,
          style: { width: 272 },
          data: {
            variant: 'section',
            tone,
            ariaLabel: group.label,
            label: (
              <>
                <Icon size={17} aria-hidden="true" />
                <strong>{group.label}</strong>
                <span>{group.entries.length}</span>
              </>
            ),
          },
        });
        group.entries.forEach((entry, index) => {
          const entryId = (entry.isLab ? 'lab-' : 'course-') + entry.id;
          nodes.push({
            id: entryId,
            type: 'courseNode',
            position: { x: x + 19, y: rowY + 63 + index * 118 },
            targetPosition: Position.Left,
            style: { width: 253 },
            data: {
              variant: 'course',
              tone,
              testId: entry.testId,
              ariaLabel: entry.title + ', ' + entry.meta,
              onActivate: () => (entry.isLab ? onOpenLab?.(entry.id) : onSelect(entry.id)),
              label: (
                <>
                  <span className="course-card__heading">
                    <span className="course-card__glyph">{entry.icon}</span>
                    <strong>{entry.title}</strong>
                    <ChevronRightIcon size={14} />
                  </span>
                  <span className="course-card__description">{entry.description}</span>
                  <span className="course-card__facts">
                    <BookOpenIcon size={12} />
                    {entry.meta}
                    {entry.progress !== undefined && <span>{entry.progress}%</span>}
                  </span>
                </>
              ),
            },
          });
          edges.push({
            id: id + '-' + entryId,
            source: id,
            target: entryId,
            type: 'smoothstep',
            pathOptions: { offset: 12, borderRadius: 6 },
          });
        });
      });
      rowY += 110 + Math.max(...columns.map((group) => group.entries.length)) * 118;
    }
    return { nodes, edges };
  }, [groups, onSelect, onOpenLab, columnsPerRow]);
  return <CourseCanvasGraph {...graph} viewKey="catalog" />;
}

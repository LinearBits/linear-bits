/**
 * Small leading glyph for each open tab — problems, lessons, and other pages
 * stay visually distinct at a glance.
 */
import {
  BookA,
  BookMarked,
  BookOpen,
  Calendar,
  LayoutGrid,
  DoorOpen,
  Drama,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Info,
  Library,
  Map as MapIcon,
  Network,
  NotebookPen,
  Shield,
  ShoppingBag,
  Tags,
  User,
  type LucideIcon,
} from 'lucide-react';
import { parsePageFromPathname, type AppPage } from '@/lib/navigation/appRoute';
import { CellPhoneIcon } from '@/shell/chrome/CellPhoneIcon';
import { MemoryHouseIcon } from '@/shell/chrome/HeaderWayfindingIcons';
import { LessonMark, ProblemMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { splitAppUrl, tabSurfaceKindForUrl, type TabSurfaceKind } from './tabIdentity';

const SURFACE_ICONS: Readonly<Record<TabSurfaceKind, LucideIcon>> = {
  problem: ProblemMark,
  lesson: LessonMark,
  quiz: HelpCircle,
  page: Library,
};

/** Destinations that are not a studio item — match the nav glyph where one exists. */
const PAGE_ICONS: Readonly<Partial<Record<AppPage, LucideIcon>>> = {
  learn: GraduationCap,
  'pattern-verse': Drama,
  plans: BookMarked,
  mobile: CellPhoneIcon,
  workspace: Library,
  scenes: BookOpen,
  'memory-rooms': MemoryHouseIcon,
  'memory-alphabet': BookA,
  'memory-language': DoorOpen,
  scratch: NotebookPen,
  course: MapIcon,
  'mind-maps': Network,
  dojo: Gamepad2,
  tech: BookA,
  experiments: FlaskConical,
  interviews: LayoutGrid,
  calendly: Calendar,
  store: ShoppingBag,
  pricing: Tags,
  profile: User,
  admin: Shield,
  about: Info,
};

export function tabIconForUrl(
  url: string,
  getItem?: (id: string) => { kind: string } | undefined,
): LucideIcon {
  const kind = tabSurfaceKindForUrl(url, getItem);
  if (kind !== 'page') return SURFACE_ICONS[kind];
  const page = parsePageFromPathname(splitAppUrl(url).pathname);
  return (page && PAGE_ICONS[page]) || SURFACE_ICONS.page;
}

/** The app page a page-kind tab opens; null for studio items and unknown paths. */
export function tabPageForUrl(
  url: string,
  getItem?: (id: string) => { kind: string } | undefined,
): AppPage | null {
  if (tabSurfaceKindForUrl(url, getItem) !== 'page') return null;
  return parsePageFromPathname(splitAppUrl(url).pathname) ?? null;
}

export function tabSurfaceKindLabel(kind: TabSurfaceKind): string {
  if (kind === 'lesson') return 'Lesson';
  if (kind === 'quiz') return 'Quiz';
  if (kind === 'problem') return 'Problem';
  return 'Page';
}

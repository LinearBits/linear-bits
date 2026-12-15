import type { ReactNode } from 'react';
import {
  BadgeCheck,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  ClipboardList,
  DoorOpen,
  Eye,
  FileText,
  Folder,
  Gamepad2,
  Keyboard,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  ListChecks,
  Moon,
  Package,
  Palette,
  PenTool,
  Play,
  Presentation,
  Receipt,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { microCodingLogo } from '@/content/microCodingLogos';
import type { SearchHit } from '@/lib/search';
import {
  isLessonKind,
  isProblemKind,
  LessonMark,
  ProblemMark,
} from '@/surfaces/learning/learn/marks/LessonMark';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';

const ICON = 'h-3.5 w-3.5';

const KIND_ICONS: Partial<Record<SearchHit['kind'], LucideIcon>> = {
  course: BookOpen,
  problem: ProblemMark,
  category: Folder,
  glossary: BookMarked,
  game: Gamepad2,
  action: Zap,
  effect: Sparkles,
  plan: ClipboardList,
  resume: FileText,
  interview: Users,
  canvas: PenTool,
  room: DoorOpen,
  article: FileText,
  knowledge: BookMarked,
  ticket: LifeBuoy,
  booking: Calendar,
  job_application: Briefcase,
  company: Building2,
  person: UserCheck,
  erp_customer: Users,
  erp_order: ShoppingBag,
  erp_invoice: Receipt,
  erp_product: Package,
  erp_employee: UserCheck,
  erp_ticket: LifeBuoy,
  erp_document: FileText,
};

const ACTION_ICONS: Record<string, LucideIcon> = {
  share: Link2,
  palette: Palette,
  present: Presentation,
  settings: Settings,
  theme: Moon,
  'mode:play': Play,
  'mode:learn': BookOpen,
  'mode:visualize': LayoutDashboard,
  'nav:plans': ListChecks,
  'nav:canvas': PenTool,
  'nav:dojo': Gamepad2,
  'nav:certifications': BadgeCheck,
  'nav:shortcuts': Keyboard,
};

function glyph(Icon: LucideIcon): ReactNode {
  return <Icon className={ICON} aria-hidden />;
}

/** Leading glyph for a search / command-palette hit. */
export function searchHitIcon(
  hit: SearchHit,
  theme?: 'light' | 'dark',
  itemKind?: string,
): ReactNode {
  if (isLessonKind(itemKind)) {
    return <LessonMark className={ICON} />;
  }
  if (isProblemKind(itemKind)) {
    return <ProblemMark className={ICON} />;
  }
  if (hit.kind === 'panel') {
    const kind = hit.id.startsWith('panel:') ? hit.id.slice(6) : hit.id;
    return nodeIcon(kind);
  }
  if (hit.kind === 'effect') {
    return glyph(Sparkles);
  }
  if (hit.id === 'theme') {
    return glyph(theme === 'dark' ? Sun : Moon);
  }
  const ActionIcon = ACTION_ICONS[hit.id];
  if (ActionIcon) return glyph(ActionIcon);
  if (hit.id.startsWith('interview:')) return glyph(Users);
  if (hit.kind === 'course') {
    const LanguageLogo = microCodingLogo(hit.id);
    if (LanguageLogo) return <LanguageLogo className="h-4 w-4" />;
  }
  const KindIcon = KIND_ICONS[hit.kind] ?? Eye;
  return glyph(KindIcon);
}

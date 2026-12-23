import type { ReactNode } from 'react';
import {
  BadgeCheckIcon,
  BookMarkedIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  EyeIcon,
  FileTextIcon,
  FolderIcon,
  Gamepad2Icon,
  KeyboardIcon,
  LayoutDashboardIcon,
  LifeBuoyIcon,
  Link2Icon,
  ListChecksIcon,
  MoonIcon,
  PackageIcon,
  PaletteIcon,
  PenToolIcon,
  PlayIcon,
  PresentationIcon,
  ReceiptIcon,
  SettingsIcon,
  ShoppingBagIcon,
  SparklesIcon,
  SunIcon,
  UserCheckIcon,
  UsersIcon,
  ZapIcon,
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
  course: BookOpenIcon,
  problem: ProblemMark,
  category: FolderIcon,
  glossary: BookMarkedIcon,
  game: Gamepad2Icon,
  action: ZapIcon,
  effect: SparklesIcon,
  plan: ClipboardListIcon,
  resume: FileTextIcon,
  interview: UsersIcon,
  canvas: PenToolIcon,
  room: DoorOpenIcon,
  article: FileTextIcon,
  knowledge: BookMarkedIcon,
  ticket: LifeBuoyIcon,
  booking: CalendarIcon,
  job_application: BriefcaseIcon,
  company: Building2Icon,
  person: UserCheckIcon,
  erp_customer: UsersIcon,
  erp_order: ShoppingBagIcon,
  erp_invoice: ReceiptIcon,
  erp_product: PackageIcon,
  erp_employee: UserCheckIcon,
  erp_ticket: LifeBuoyIcon,
  erp_document: FileTextIcon,
};

const ACTION_ICONS: Record<string, LucideIcon> = {
  share: Link2Icon,
  palette: PaletteIcon,
  present: PresentationIcon,
  settings: SettingsIcon,
  theme: MoonIcon,
  'mode:play': PlayIcon,
  'mode:learn': BookOpenIcon,
  'mode:visualize': LayoutDashboardIcon,
  'nav:plans': ListChecksIcon,
  'nav:canvas': PenToolIcon,
  'nav:dojo': Gamepad2Icon,
  'nav:certifications': BadgeCheckIcon,
  'nav:shortcuts': KeyboardIcon,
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
    return glyph(SparklesIcon);
  }
  if (hit.id === 'theme') {
    return glyph(theme === 'dark' ? SunIcon : MoonIcon);
  }
  const ActionIcon = ACTION_ICONS[hit.id];
  if (ActionIcon) return glyph(ActionIcon);
  if (hit.id.startsWith('interview:')) return glyph(UsersIcon);
  if (hit.kind === 'course') {
    const LanguageLogo = microCodingLogo(hit.id);
    if (LanguageLogo) return <LanguageLogo className="h-4 w-4" />;
  }
  const KindIcon = KIND_ICONS[hit.kind] ?? EyeIcon;
  return glyph(KindIcon);
}

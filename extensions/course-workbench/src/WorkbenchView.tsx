import { useId, useState } from 'react';
import { BookOpen, FileText, Layers, Map as MapIcon, Wrench } from 'lucide-react';
import {
  usePlatformContext,
  usePlatformHost,
  type CourseStudyKitInfo,
  type PlatformContext,
} from '@linearbits/sdk';
import {
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  ProgressRingSvg,
  Select,
  tabPanelProps,
  Tabs,
  useModuleScreen,
} from '@linearbits/sdk/ui';
import { CheatsheetView } from './CheatsheetView';
import { FlashcardsView } from './FlashcardsView';
import { GlossaryView } from './GlossaryView';
import { PANEL_PAD, SECTION_GAP, Toolbar, usePref } from './layout';
import { StudyBoundary } from './studyUi';
import { ToolkitView } from './ToolkitView';

const TABS = [
  { id: 'tools', label: 'Tools', icon: Wrench, what: 'the toolkit' },
  { id: 'flashcards', label: 'Flashcards', icon: Layers, what: 'the flashcards' },
  { id: 'glossary', label: 'Glossary', icon: BookOpen, what: 'the glossary' },
  { id: 'cheatsheet', label: 'Cheatsheet', icon: FileText, what: 'the cheatsheet' },
] as const;

type WorkbenchTab = (typeof TABS)[number]['id'];
const TAB_ITEMS = TABS.map(({ id, label, icon: Icon }) => ({
  id,
  label: (
    <span className="flex items-center gap-1">
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  ),
}));
const TAB_IDS = TABS.map((item) => item.id);

const LAST_KIT_KEY = 'last-kit';
const LAST_TAB_KEY = 'last-tab';

/** The kit for where the learner is: the open course or category, then the editor language. */
function contextKit(
  kits: readonly CourseStudyKitInfo[],
  { courseId, language }: PlatformContext,
): CourseStudyKitInfo | undefined {
  const byCourse =
    courseId === null
      ? undefined
      : kits.find((kit) => kit.id === courseId || kit.categoryIds?.includes(courseId));
  return (
    byCourse ?? (language === null ? undefined : kits.find((kit) => kit.language === language))
  );
}

export default function WorkbenchView() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const { kits } = host.courseStudy;
  const [kitId, setKitId] = useState(() => {
    const remembered = host.state.getLocal<string>(LAST_KIT_KEY, '');
    const preferred =
      contextKit(kits, context) ?? kits.find((kit) => kit.id === remembered) ?? kits[0];
    return preferred?.id ?? '';
  });
  const [tab, setTab] = usePref<WorkbenchTab>(LAST_TAB_KEY, 'tools', TAB_IDS);
  const tabsId = useId();
  const onModulePage = useModuleScreen() !== null;
  const kit = kits.find((candidate) => candidate.id === kitId) ?? kits[0];
  const current = TABS.find((item) => item.id === tab) ?? TABS[0];

  if (!kit) {
    return (
      <EmptyState
        illustration="empty-extensions"
        title="No course study kits installed"
        hint="Course packs that export ./toolkit, ./flashcards, ./glossary and ./cheatsheet appear here."
      />
    );
  }

  return (
    <div
      className={cn(
        '@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain p-[var(--hpad,0.75rem)]',
        SECTION_GAP,
      )}
    >
      <Card
        className={PANEL_PAD}
        title="Course Workbench"
        headingLevel={onModulePage ? 1 : 3}
        summary={
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <ProgressRingSvg
              value={TABS.findIndex((item) => item.id === tab) + 1}
              max={TABS.length}
              size={18}
              strokeWidth={2.2}
              tone="accent"
            />
            <Badge tone="neutral">
              {kits.length} {kits.length === 1 ? 'kit' : 'kits'}
            </Badge>
          </span>
        }
        actions={
          <Button
            size="xs"
            variant="quiet"
            data-print="hide"
            onClick={() => host.navigate(kit.path)}
          >
            <MapIcon className="size-3.5" aria-hidden />
            Course map
          </Button>
        }
      >
        <Toolbar
          label="Workbench view"
          start={
            <div className="flex w-full flex-wrap items-end justify-between gap-2">
              <div className="w-full @md:w-56">
                <Select
                  label="Course"
                  value={kit.id}
                  options={kits.map((candidate) => ({
                    value: candidate.id,
                    label: candidate.title,
                  }))}
                  onChange={(event) => {
                    setKitId(event.target.value);
                    host.state.setLocal(LAST_KIT_KEY, event.target.value);
                  }}
                />
              </div>
              <div className="min-w-0 @max-[26rem]:w-full" data-print="hide">
                <Tabs
                  className="@max-[26rem]:grid @max-[26rem]:grid-cols-2"
                  idPrefix={tabsId}
                  aria-label="Workbench views"
                  items={TAB_ITEMS}
                  value={tab}
                  onChange={setTab}
                />
              </div>
            </div>
          }
        />
      </Card>
      <div {...tabPanelProps(tabsId, tab)}>
        <StudyBoundary what={current?.what ?? 'this tab'} resetKey={`${kit.id}:${tab}`}>
          {tab === 'tools' ? <ToolkitView key={kit.id} kitId={kit.id} /> : null}
          {tab === 'flashcards' ? <FlashcardsView key={kit.id} kit={kit} /> : null}
          {tab === 'glossary' ? <GlossaryView key={kit.id} kitId={kit.id} /> : null}
          {tab === 'cheatsheet' ? <CheatsheetView key={kit.id} kitId={kit.id} /> : null}
        </StudyBoundary>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useId, useState } from 'react';
import { BookOpenIcon, CpuIcon, FileTextIcon, LayersIcon, MapIcon, WrenchIcon } from 'lucide-react';
import {
  usePlatformContext,
  usePlatformHost,
  type CourseStudyKitInfo,
  type PlatformContext,
} from '@linearbits/sdk';
import {
  Badge,
  Button,
  cn,
  EmptyState,
  tabPanelProps,
  Tabs,
  useModuleScreen,
} from '@linearbits/sdk/ui';
import { CheatsheetView } from './CheatsheetView';
import { FieldSelect } from './controls';
import { FlashcardsView } from './FlashcardsView';
import { GlossaryView } from './GlossaryView';
import { readUrlParam, replaceUrlParams, SECTION_GAP, usePref } from './layout';
import { StudyBoundary } from './studyUi';
import { ToolkitView } from './ToolkitView';

const TABS = [
  { id: 'tools', label: 'Tools', icon: WrenchIcon, what: 'the toolkit' },
  { id: 'flashcards', label: 'Flashcards', icon: LayersIcon, what: 'the flashcards' },
  { id: 'glossary', label: 'Glossary', icon: BookOpenIcon, what: 'the glossary' },
  { id: 'cheatsheet', label: 'Cheatsheet', icon: FileTextIcon, what: 'the cheatsheet' },
] as const;

type WorkbenchTab = (typeof TABS)[number]['id'];
const TAB_ITEMS = TABS.map(({ id, label, icon: Icon }) => ({
  id,
  label: (
    <span className="flex items-center gap-1 sm:gap-1.5">
      <Icon className="hidden size-3.5 shrink-0 sm:inline-block" aria-hidden="true" />
      <span>{label}</span>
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
  const onModulePage = useModuleScreen() !== null;

  const [kitId, setKitId] = useState(() => {
    if (onModulePage) {
      const fromUrl = readUrlParam('kit');
      if (fromUrl && kits.some((kit) => kit.id === fromUrl)) return fromUrl;
    }
    const remembered = host.state.getLocal<string>(LAST_KIT_KEY, '');
    const preferred =
      contextKit(kits, context) ?? kits.find((kit) => kit.id === remembered) ?? kits[0];
    return preferred?.id ?? '';
  });

  const [storedTab, setStoredTab] = usePref<WorkbenchTab>(LAST_TAB_KEY, 'tools', TAB_IDS);
  const [urlTab, setUrlTab] = useState<WorkbenchTab | null>(() => {
    if (!onModulePage) return null;
    const raw = readUrlParam('tab');
    return raw && (TAB_IDS as readonly string[]).includes(raw) ? (raw as WorkbenchTab) : null;
  });

  const tab = urlTab ?? storedTab;
  const setTab = useCallback(
    (next: WorkbenchTab) => {
      setUrlTab(null);
      setStoredTab(next);
      if (onModulePage) replaceUrlParams({ tab: next, tool: next === 'tools' ? readUrlParam('tool') : null });
    },
    [onModulePage, setStoredTab],
  );

  const tabsId = useId();
  const kit = kits.find((candidate) => candidate.id === kitId) ?? kits[0];
  const current = TABS.find((item) => item.id === tab) ?? TABS[0];

  const selectKit = useCallback(
    (nextId: string) => {
      setKitId(nextId);
      host.state.setLocal(LAST_KIT_KEY, nextId);
      if (onModulePage) replaceUrlParams({ kit: nextId, tool: null });
    },
    [host.state, onModulePage],
  );

  useEffect(() => {
    if (!onModulePage || !kit) return;
    if (readUrlParam('kit') || readUrlParam('tab')) {
      replaceUrlParams({ kit: kit.id, tab });
    }
  }, [onModulePage, kit, tab]);

  if (!kit) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <EmptyState
          illustration="empty-extensions"
          title="No course study kits installed"
          hint="Course packs that export ./toolkit, ./flashcards, ./glossary and ./cheatsheet appear here."
        />
      </div>
    );
  }

  const courseOptions = kits.map((candidate) => ({
    value: candidate.id,
    label: candidate.title,
  }));

  const tabBody = (
    <div {...tabPanelProps(tabsId, tab)} className="min-w-0">
      <StudyBoundary what={current?.what ?? 'this tab'} resetKey={`${kit.id}:${tab}`}>
        {tab === 'tools' ? <ToolkitView key={kit.id} kitId={kit.id} /> : null}
        {tab === 'flashcards' ? <FlashcardsView key={kit.id} kit={kit} /> : null}
        {tab === 'glossary' ? <GlossaryView key={kit.id} kitId={kit.id} /> : null}
        {tab === 'cheatsheet' ? <CheatsheetView key={kit.id} kitId={kit.id} /> : null}
      </StudyBoundary>
    </div>
  );

  if (onModulePage) {
    return (
      <div className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-bg">
        <header className="sticky top-0 z-10 border-b border-edge bg-panel/95 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-2 px-3 pt-2.5 sm:gap-2.5 sm:px-6 sm:pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-lg border border-edge bg-panel2/80 text-[var(--accent)] sm:size-8"
                >
                  <CpuIcon className="size-4" strokeWidth={2} />
                </span>
                <h1 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-ink sm:text-[19px]">
                  Course Workbench
                </h1>
                <span
                  aria-hidden="true"
                  className="hidden h-4 w-px bg-edge sm:inline-block"
                />
                <FieldSelect
                  label="Course"
                  hideLabel
                  value={kit.id}
                  options={courseOptions}
                  onChange={(event) => selectKit(event.target.value)}
                  wrapperClassName="hidden w-56 sm:block"
                  className="h-8 bg-panel2/45 text-[13px]"
                />
                <Badge tone="neutral" className="hidden tabular-nums md:inline-flex">
                  {kits.length} {kits.length === 1 ? 'kit' : 'kits'}
                </Badge>
              </div>
              <div className="flex shrink-0 items-center gap-1.5" data-print="hide">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2.5 sm:px-3"
                  onClick={() => host.navigate(kit.path)}
                >
                  <MapIcon className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Course map</span>
                  <span className="sr-only sm:hidden">Course map</span>
                </Button>
              </div>
            </div>
            <div className="sm:hidden">
              <FieldSelect
                label="Course"
                hideLabel
                value={kit.id}
                options={courseOptions}
                onChange={(event) => selectKit(event.target.value)}
                wrapperClassName="w-full"
                className="h-9 bg-panel2/45 text-[13px]"
              />
            </div>
            <div className="min-w-0" data-print="hide">
              <Tabs
                className="grid w-full grid-cols-4 gap-0.5 border-b-0 sm:flex sm:flex-nowrap sm:gap-1 [&>[role=tab]]:justify-center [&>[role=tab]]:whitespace-nowrap [&>[role=tab]]:px-1.5 [&>[role=tab]]:py-2 [&>[role=tab]]:text-[11.5px] sm:[&>[role=tab]]:shrink-0 sm:[&>[role=tab]]:px-3 sm:[&>[role=tab]]:text-xs"
                idPrefix={tabsId}
                aria-label="Workbench views"
                items={TAB_ITEMS}
                value={tab}
                onChange={setTab}
              />
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1480px] flex-1 px-3 pt-4 pb-24 sm:px-6 sm:pt-5 print:max-w-none print:p-0">
          {tabBody}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        '@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain p-[var(--hpad,0.75rem)] pb-16',
        SECTION_GAP,
      )}
    >
      <section className="min-w-0 rounded-xl border border-edge bg-panel p-3 text-ink">
        <header className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="grid size-6 shrink-0 place-items-center rounded-md border border-edge bg-panel2/80 text-[var(--accent)]"
            >
              <CpuIcon className="size-3.5" />
            </span>
            <h3 className="truncate text-sm font-semibold text-ink">Course Workbench</h3>
            <Badge tone="neutral" className="hidden tabular-nums sm:inline-flex">
              {kits.length} {kits.length === 1 ? 'kit' : 'kits'}
            </Badge>
          </div>
          <Button
            size="xs"
            variant="quiet"
            data-print="hide"
            onClick={() => host.navigate(kit.path)}
          >
            <MapIcon className="size-3.5" aria-hidden="true" />
            Course map
          </Button>
        </header>
        <div className="flex w-full flex-wrap items-end justify-between gap-2">
          <FieldSelect
            label="Course"
            value={kit.id}
            options={courseOptions}
            onChange={(event) => selectKit(event.target.value)}
            wrapperClassName="w-full @md:w-56"
          />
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
      </section>
      {tabBody}
    </div>
  );
}

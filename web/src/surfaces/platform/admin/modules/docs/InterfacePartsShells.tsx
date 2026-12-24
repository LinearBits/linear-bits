import { useState } from 'react';
import { BoxIcon, PlusIcon, ReceiptIcon, StoreIcon, TruckIcon } from 'lucide-react';
import {
  Btn,
  Chip,
  InnerSideBarFilterSearchInput,
  InnerSideBarFilters,
  InnerSideBarTitle,
  InnerSideMenu,
  InnerSideMenuCollapsible,
  InnerSideMenuItem,
  InnerSideMenuSeparator,
  PageBreadcrumbs,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageContainer,
  PageNav,
  PageNavItem,
  PageSectionContent,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
  SidebarControlMenu,
  SidebarFrame,
  SidebarGroup,
  SidebarRowIcon,
  SidebarRowLabel,
  SidebarTooltip,
  SkipToContent,
  SteppedFlow,
  SteppedFlowHeader,
  WorkspacePageHeader,
  cn,
  sidebarRowClass,
  type SidebarBehavior,
} from '@linearbits/sdk/ui';
import { ChromeLabel } from '@linearbits/design/ui/ChromeLabel';
import { PageHeader } from '@linearbits/design/ui/PageHeader';
import { Toc } from '@linearbits/design/ui/Toc';
import { Frame, UsedIn, type PartGroup } from './InterfacePartsKit';

function PageScaffold() {
  const [tab, setTab] = useState<'details' | 'orders'>('details');
  return (
    <Frame>
      <PageBreadcrumbs label="Example breadcrumbs">
        <PageBreadcrumbsItem>Suppliers</PageBreadcrumbsItem>
        <PageBreadcrumbsSeparator />
        <PageBreadcrumbsItem current>Example Paper Goods</PageBreadcrumbsItem>
      </PageBreadcrumbs>
      <PageNav label="Example supplier pages">
        <PageNavItem active={tab === 'details'} onClick={() => setTab('details')}>
          Details
        </PageNavItem>
        <PageNavItem active={tab === 'orders'} count={3} onClick={() => setTab('orders')}>
          Orders
        </PageNavItem>
      </PageNav>
      <PageContainer size="small">
        <PageSplitSection compact>
          <PageSectionMeta>
            <PageSectionSummary>
              <PageSectionTitle>{tab === 'details' ? 'Terms' : 'Open orders'}</PageSectionTitle>
              <PageSectionDescription>
                {tab === 'details' ? 'How this supplier is paid.' : 'Sent and not yet received.'}
              </PageSectionDescription>
            </PageSectionSummary>
          </PageSectionMeta>
          <PageSectionContent>
            <p className="m-0 text-sm text-ink">
              {tab === 'details' ? 'Pay within 30 days' : '3 orders on the way'}
            </p>
          </PageSectionContent>
        </PageSplitSection>
      </PageContainer>
    </Frame>
  );
}

const SETUP_STEPS = [
  { id: 'store', label: 'Name the store' },
  { id: 'hours', label: 'Set the hours' },
  { id: 'review', label: 'Check and finish' },
] as const;

function StoreSetup() {
  const [step, setStep] = useState('store');
  const label = SETUP_STEPS.find((entry) => entry.id === step)?.label ?? 'Name the store';
  return (
    <Frame>
      <SteppedFlow
        steps={SETUP_STEPS}
        currentStep={step}
        onStepChange={setStep}
        finalAction={{ label: 'Finish', onClick: () => setStep('store') }}
      >
        <SteppedFlowHeader title={label} description="An example. Nothing is saved." />
      </SteppedFlow>
    </Frame>
  );
}

const SIDEBAR_ROWS = [
  { id: 'orders', label: 'Orders', icon: ReceiptIcon },
  { id: 'stock', label: 'Stock', icon: BoxIcon },
  { id: 'deliveries', label: 'Deliveries', icon: TruckIcon },
] as const;

function ExampleSidebar() {
  const [behavior, setBehavior] = useState<SidebarBehavior>('open');
  const [current, setCurrent] = useState('orders');
  const collapsed = behavior !== 'open';
  return (
    <Frame className="h-64">
      <div className={cn('h-full border-e border-edge', collapsed ? 'w-12' : 'w-56')}>
        <SidebarFrame
          collapsed={collapsed}
          label="Example sidebar"
          footerLabel="Example sidebar controls"
          footer={<SidebarControlMenu value={behavior} onChange={setBehavior} />}
        >
          <SidebarGroup label="Sales" collapsed={collapsed} headingId="interface-sidebar-sales">
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {SIDEBAR_ROWS.map((row) => (
                <li key={row.id}>
                  <SidebarTooltip label={row.label} enabled={collapsed}>
                    <button
                      type="button"
                      tabIndex={0}
                      aria-current={current === row.id ? 'page' : undefined}
                      onClick={() => setCurrent(row.id)}
                      className={cn(sidebarRowClass({ collapsed }), !collapsed && 'w-full')}
                    >
                      <SidebarRowIcon icon={row.icon} />
                      <SidebarRowLabel collapsed={collapsed}>{row.label}</SidebarRowLabel>
                    </button>
                  </SidebarTooltip>
                </li>
              ))}
            </ul>
          </SidebarGroup>
        </SidebarFrame>
      </div>
    </Frame>
  );
}

const BEHAVIOR_NOTE: Readonly<Record<SidebarBehavior, string>> = {
  open: 'Stays open beside the page',
  closed: 'Stays a strip of icons',
  expandable: 'Opens over the page when pointed at',
};

function BehaviorPicker() {
  const [behavior, setBehavior] = useState<SidebarBehavior>('expandable');
  return (
    <>
      <SidebarControlMenu value={behavior} onChange={setBehavior} showLabel />
      <p className="m-0 self-center text-[12px] text-ink3">{BEHAVIOR_NOTE[behavior]}</p>
    </>
  );
}

const REPORTS = ['Sales by day', 'Sales by store', 'Returns', 'Low stock'] as const;

function ReportMenu() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>('Sales by day');
  const needle = query.trim().toLowerCase();
  return (
    <Frame className="max-w-64">
      <InnerSideMenu label="Example reports">
        <InnerSideBarTitle>Reports</InnerSideBarTitle>
        <InnerSideBarFilters>
          <InnerSideBarFilterSearchInput
            label="Filter example reports"
            placeholder="Filter"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery('')}
          />
        </InnerSideBarFilters>
        <InnerSideMenuCollapsible title="Shared">
          {REPORTS.filter((report) => report.toLowerCase().includes(needle)).map((report) => (
            <InnerSideMenuItem
              key={report}
              tabIndex={0}
              active={active === report}
              onClick={() => setActive(report)}
            >
              {report}
            </InnerSideMenuItem>
          ))}
        </InnerSideMenuCollapsible>
        <InnerSideMenuSeparator />
        <InnerSideMenuCollapsible title="Yours" defaultOpen={false}>
          <InnerSideMenuItem tabIndex={0} onClick={() => setActive('Weekly count')}>
            Weekly count
          </InnerSideMenuItem>
        </InnerSideMenuCollapsible>
      </InnerSideMenu>
    </Frame>
  );
}

function GuideContents() {
  const [active, setActive] = useState('interface-toc-pack');
  return (
    <Toc
      title="Example contents"
      items={[
        { id: 'interface-toc-pack', label: 'Pack an order' },
        { id: 'interface-toc-fragile', label: 'Fragile items', level: 3 },
        { id: 'interface-toc-send', label: 'Send it' },
      ]}
      activeId={active}
      onSelect={setActive}
    />
  );
}

export const SHELL_PARTS: PartGroup = {
  title: 'Page shells',
  parts: [
    {
      name: 'WorkspacePageHeader',
      files: ['WorkspacePageHeader'],
      rule: 'The top of every workspace page: its name, one line about it, and the main button at the right end.',
      example: (
        <Frame>
          <WorkspacePageHeader
            headingLevel={2}
            icon={<StoreIcon aria-hidden="true" />}
            eyebrow="Sales"
            title="Example orders"
            subtitle="Everything waiting to be packed"
            meta={<Chip tone="muted">12</Chip>}
            actions={
              <Btn size="sm" variant="primary" icon={<PlusIcon size={14} aria-hidden="true" />}>
                New order
              </Btn>
            }
          />
        </Frame>
      ),
    },
    {
      name: 'PageHeader',
      files: ['PageHeader'],
      rule: 'A slim top bar for a tool that fills the window. For a page inside a workspace, use WorkspacePageHeader.',
      example: (
        <Frame>
          <PageHeader
            icon={<BoxIcon size={16} aria-hidden="true" />}
            eyebrow="Example tool"
            title="Shelf planner"
            actions={
              <Btn size="xs" variant="quiet">
                Share
              </Btn>
            }
          />
        </Frame>
      ),
    },
    {
      name: 'PageLayout',
      files: ['PageLayout'],
      rule: 'The body of a page: breadcrumbs, a row of page links, a width from the four kinds of page, and sections.',
      example: <PageScaffold />,
    },
    {
      name: 'SteppedFlow',
      files: ['SteppedFlow'],
      rule: 'A setup that has to happen in order. Next waits until the step is valid. If the order does not matter, use one form.',
      example: <StoreSetup />,
    },
    {
      name: 'DocumentReader',
      files: ['DocumentReader'],
      rule: 'Long public documents, with contents beside them. It owns the page title and the address, so use one per page.',
      example: <UsedIn>public pages such as the privacy policy</UsedIn>,
    },
    {
      name: 'ChromeLabel',
      files: ['ChromeLabel'],
      rule: 'The small label on a dock tab or over a group in a toolbar. For the label of an input, use Field.',
      example: (
        <>
          <ChromeLabel size="sm">Tools</ChromeLabel>
          <ChromeLabel size="sm" uppercase={false}>
            Layers
          </ChromeLabel>
          <ChromeLabel size="sm" mono>
            Row 14
          </ChromeLabel>
        </>
      ),
    },
  ],
};

export const NAVIGATION_PARTS: PartGroup = {
  title: 'Navigation',
  parts: [
    {
      name: 'SidebarFrame',
      files: ['SidebarFrame'],
      rule: 'The main sidebar of every product: identity on top, groups of links, controls at the bottom. For a menu inside one page, use InnerSideMenu.',
      example: <ExampleSidebar />,
    },
    {
      name: 'SidebarControlMenu',
      files: ['SidebarControl'],
      rule: 'Lets each person choose how the sidebar behaves. It comes first in the sidebar footer.',
      example: <BehaviorPicker />,
    },
    {
      name: 'InnerSideMenu',
      files: ['InnerSideMenu'],
      rule: 'A second, smaller menu for the parts of one page, such as saved reports. Filter it when it is long.',
      example: <ReportMenu />,
    },
    {
      name: 'Toc',
      files: ['Toc'],
      rule: 'The headings of a long page, with the current one marked. Leave it out when everything fits on one screen.',
      example: <GuideContents />,
    },
    {
      name: 'SkipToContent',
      files: ['SkipToContent'],
      rule: 'The first thing Tab reaches in an app, so keyboard users can pass the menus. Use one per app.',
      example: (
        <Frame className="px-3 pb-3 pt-14">
          <SkipToContent href="#interface-skip-target">Skip to the example</SkipToContent>
          <p id="interface-skip-target" className="m-0 text-sm text-ink2">
            Press Tab into this box to see the link.
          </p>
        </Frame>
      ),
    },
  ],
};

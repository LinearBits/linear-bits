// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Admonition,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CodeBlock,
  CollapsibleCardSection,
  DataInput,
  EmptyStatePresentational,
  ErrorDisplay,
  FilterBar,
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormItemLayout,
  GenericSkeletonLoader,
  InfoTooltip,
  InnerSideBarFilterSearchInput,
  InnerSideMenu,
  InnerSideMenuCollapsible,
  InnerSideMenuItem,
  KeyboardShortcut,
  LoadingLine,
  MetricCard,
  MetricCardContent,
  MetricCardDifferential,
  MetricCardHeader,
  MetricCardLabel,
  MetricCardSparkline,
  MetricCardValue,
  PageBreadcrumbs,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageContainer,
  PageHeaderAside,
  PageHeaderDescription,
  PageHeaderMeta,
  PageHeaderSummary,
  PageHeaderTitle,
  PageNav,
  PageNavItem,
  PageSection,
  PageSectionContent,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
  RadioGroupCard,
  RadioGroupCardItem,
  RadioGroupStacked,
  RadioGroupStackedItem,
  ScaffoldContainer,
  ScaffoldHeader,
  ScaffoldSection,
  ScaffoldSectionContent,
  ScaffoldSectionDescription,
  ScaffoldSectionTitle,
  ShadowScrollArea,
  ShimmeringLoader,
  SidePanel,
  SimpleCodeBlock,
  StatusCode,
  StudioPageHeader,
  TextConfirmDialog,
  TimestampInfo,
  Toc,
  type FilterBarValue,
} from '../index';

afterEach(cleanup);

describe('Studio UI patterns', () => {
  it('renders PageBreadcrumbs, PageNav, PageContainer, and horizontal PageSplitSection', () => {
    render(
      <div>
        <PageBreadcrumbs
          actions={
            <button tabIndex={0} type="button">
              Save
            </button>
          }
        >
          <PageBreadcrumbsItem>Settings</PageBreadcrumbsItem>
          <PageBreadcrumbsSeparator />
          <PageBreadcrumbsItem current>Workspace</PageBreadcrumbsItem>
        </PageBreadcrumbs>
        <PageNav size="small">
          <PageNavItem active>General</PageNavItem>
          <PageNavItem count={3}>Keys</PageNavItem>
        </PageNav>
        <PageContainer size="small">
          <PageSplitSection orientation="horizontal">
            <PageSectionMeta>
              <PageSectionSummary>
                <PageSectionTitle>Identity</PageSectionTitle>
                <PageSectionDescription>Account display settings.</PageSectionDescription>
              </PageSectionSummary>
            </PageSectionMeta>
            <PageSectionContent>Body</PageSectionContent>
          </PageSplitSection>
        </PageContainer>
      </div>,
    );
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByText('Workspace').closest('li')?.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'General' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByText('Identity')).toBeTruthy();
  });

  it('toggles InnerSideMenuCollapsible and filters InnerSideBarFilterSearchInput', () => {
    const onClear = vi.fn();
    render(
      <InnerSideMenu label="Admin menu">
        <InnerSideBarFilterSearchInput
          value="billing"
          onChange={() => undefined}
          onClear={onClear}
        />
        <InnerSideMenuCollapsible title="System" count={2}>
          <InnerSideMenuItem active>Overview</InnerSideMenuItem>
          <InnerSideMenuItem>Billing</InnerSideMenuItem>
        </InnerSideMenuCollapsible>
      </InnerSideMenu>,
    );
    expect(screen.getByText('Overview')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /System/ }));
    expect(screen.queryByText('Overview')).toBeNull();
  });

  it('renders Admonition tones, dismiss action, and alert role for destructive type', () => {
    const onDismiss = vi.fn();
    render(
      <Admonition
        type="destructive"
        title="Danger zone"
        description="This action cannot be undone."
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notice' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('handles FormCard dirty footer and RadioGroupStacked / RadioGroupCard selection', () => {
    const onRadio = vi.fn();
    const onCard = vi.fn();
    render(
      <FormCard>
        <FormCardContent>
          <FormItemLayout
            layout="horizontal"
            label="Visibility"
            description="Choose who can see this."
          >
            <RadioGroupStacked value="private" onValueChange={onRadio} aria-label="Visibility">
              <RadioGroupStackedItem value="private" label="Private" description="Only you" />
              <RadioGroupStackedItem value="team" label="Team" description="Workspace members" />
            </RadioGroupStacked>
          </FormItemLayout>
          <FormItemLayout layout="vertical" label="Density">
            <RadioGroupCard value="compact" onValueChange={onCard} aria-label="Density">
              <RadioGroupCardItem value="compact" label="Compact" />
              <RadioGroupCardItem value="ultra" label="Ultra" />
            </RadioGroupCard>
          </FormItemLayout>
        </FormCardContent>
        <FormCardFooter dirty>
          <button tabIndex={0} type="button">
            Save
          </button>
        </FormCardFooter>
      </FormCard>,
    );
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByText('Team'));
    expect(onRadio).toHaveBeenCalledWith('team');
    fireEvent.click(screen.getByText('Ultra'));
    expect(onCard).toHaveBeenCalledWith('ultra');
  });

  it('guards TextConfirmDialog submission until exact confirmation text matches', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <TextConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete workspace"
        confirmString="acme-prod"
        confirmLabel="Delete forever"
        alert={{ title: 'Permanent', description: 'All records will be removed.' }}
        enableCopy
      />,
    );
    const submit = screen.getByRole('button', { name: 'Delete forever' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(document.activeElement).toBe(input);
    expect(input.placeholder).toBe('');
    fireEvent.change(input, { target: { value: 'wrong' } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'acme-prod' } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('masks secrets in DataInput until revealed and copies when unmasked', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const onCopied = vi.fn();
    render(
      <DataInput
        value="sk-secret-123"
        readOnly
        reveal
        copy
        onCopied={onCopied}
        aria-label="API key"
      />,
    );
    const input = screen.getByLabelText('API key') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(screen.queryByRole('button', { name: 'Copy value' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reveal value' }));
    expect(input.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Copy value' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('sk-secret-123'));
    expect(onCopied).toHaveBeenCalledTimes(1);
  });

  it('builds and removes structured FilterBar chips', () => {
    let current: FilterBarValue = { freeform: '', conditions: [] };
    const handleChange = vi.fn((next: FilterBarValue) => {
      current = next;
    });
    const properties = [
      {
        key: 'status',
        label: 'Status',
        operators: ['='],
        options: [
          { value: 'open', label: 'Open' },
          { value: 'closed', label: 'Closed' },
        ],
      },
    ];
    const { rerender } = render(
      <FilterBar properties={properties} value={current} onChange={handleChange} />,
    );
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.mouseDown(screen.getByRole('option', { name: /Status/ }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /Open/ }));
    expect(current.conditions).toHaveLength(1);
    expect(current.conditions[0]?.property).toBe('status');
    expect(current.conditions[0]?.value).toBe('open');

    rerender(<FilterBar properties={properties} value={current} onChange={handleChange} />);
    expect(screen.getByText('Open')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Status filter' }));
    expect(current.conditions).toHaveLength(0);
  });

  it('opens TimestampInfo popover, colors StatusCode, and renders MetricCard skeletons when loading', () => {
    const { rerender } = render(
      <div>
        <TimestampInfo value="2026-12-15T12:00:00.000Z" />
        <StatusCode code={201} />
        <StatusCode code={503} />
        <MetricCard isLoading>
          <MetricCardHeader>
            <MetricCardLabel>Latency</MetricCardLabel>
          </MetricCardHeader>
          <MetricCardContent>
            <MetricCardValue>42ms</MetricCardValue>
            <MetricCardDifferential variant="positive">-12%</MetricCardDifferential>
            <MetricCardSparkline values={[10, 20, 15]} />
          </MetricCardContent>
        </MetricCard>
      </div>,
    );
    expect(screen.queryByText('42ms')).toBeNull();
    expect(screen.getByText('201').getAttribute('data-tone')).toBe('good');
    expect(screen.getByText('503').getAttribute('data-tone')).toBe('bad');

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('dialog', { name: 'Timestamp details' })).toBeTruthy();
    expect(screen.getByText('UTC')).toBeTruthy();

    rerender(
      <MetricCard isLoading={false}>
        <MetricCardContent>
          <MetricCardValue>42ms</MetricCardValue>
        </MetricCardContent>
      </MetricCard>,
    );
    expect(screen.getByText('42ms')).toBeTruthy();
  });

  it('lists the local time zone in the TimestampInfo popover only when it is not UTC', () => {
    const { rerender } = render(
      <TimestampInfo value="2026-12-15T12:00:00.000Z" timeZone="America/New_York" />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button', { name: /^UTC/ }).textContent).toContain('12:00:00');
    expect(screen.getByRole('button', { name: /^America\/New_York/ }).textContent).toContain(
      '07:00:00',
    );

    for (const timeZone of ['UTC', 'Etc/UTC']) {
      rerender(<TimestampInfo value="2026-12-15T12:00:00.000Z" timeZone={timeZone} />);
      expect(screen.getAllByRole('button', { name: /UTC/ })).toHaveLength(1);
    }
  });

  it('renders ErrorDisplay, EmptyStatePresentational, KeyboardShortcut, InfoTooltip, LoadingLine, and ShadowScrollArea', () => {
    render(
      <div>
        <ErrorDisplay
          title="Failed to load"
          errorMessage="ECONNREFUSED"
          helpLabel="Support"
          helpHref="#help"
        />
        <EmptyStatePresentational title="Create your first pipeline" description="Automate checks.">
          <button tabIndex={0} type="button">
            New pipeline
          </button>
        </EmptyStatePresentational>
        <KeyboardShortcut keys={['Meta', 'K']} variant="keycaps" />
        <InfoTooltip label="About quota">Daily quota resets at UTC midnight.</InfoTooltip>
        <LoadingLine loading label="Refreshing" />
        <ShadowScrollArea>
          <div>Scrollable content</div>
        </ShadowScrollArea>
      </div>,
    );
    expect(screen.getByText('ECONNREFUSED')).toBeTruthy();
    expect(screen.getByText('Create your first pipeline')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Refreshing' })).toBeTruthy();
    expect(screen.getByText('Scrollable content')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'About quota' }));
    expect(screen.getByRole('tooltip').textContent).toContain('UTC midnight');
  });

  it('renders StudioPageHeader, ScaffoldContainer/Section, PageSection alias, and ShimmeringLoader', () => {
    render(
      <div>
        <StudioPageHeader size="large">
          <PageHeaderMeta size="large">
            <PageHeaderSummary>
              <PageHeaderTitle>Database Settings</PageHeaderTitle>
              <PageHeaderDescription>
                Manage connection pooling and extensions.
              </PageHeaderDescription>
            </PageHeaderSummary>
            <PageHeaderAside>
              <button tabIndex={0} type="button">
                Reset
              </button>
            </PageHeaderAside>
          </PageHeaderMeta>
        </StudioPageHeader>
        <ScaffoldContainer bottomPadding>
          <ScaffoldHeader>
            <ScaffoldSectionTitle>General</ScaffoldSectionTitle>
            <ScaffoldSectionDescription>Workspace configuration.</ScaffoldSectionDescription>
          </ScaffoldHeader>
          <ScaffoldSection>
            <ScaffoldSectionContent>Form body</ScaffoldSectionContent>
          </ScaffoldSection>
          <PageSection orientation="horizontal">
            <PageSectionContent>Split body</PageSectionContent>
          </PageSection>
        </ScaffoldContainer>
        <ShimmeringLoader delayIndex={1} />
        <GenericSkeletonLoader />
      </div>,
    );
    expect(screen.getByRole('heading', { name: 'Database Settings' })).toBeTruthy();
    expect(screen.getByText('Workspace configuration.')).toBeTruthy();
    expect(screen.getByText('Form body')).toBeTruthy();
    expect(screen.getByText('Split body')).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeTruthy();
  });

  it('renders SidePanel, Card, CollapsibleCardSection, CodeBlock, and Toc', () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(
      <div>
        <Card>
          <CardHeader>
            <CardTitle>Connection Pooler</CardTitle>
            <CardDescription>Transaction mode settings</CardDescription>
          </CardHeader>
          <CardContent>Port 6543</CardContent>
          <CardFooter>Healthy</CardFooter>
        </Card>
        <CollapsibleCardSection title="Advanced SSL" defaultOpen={false}>
          <div>SSL Certs</div>
        </CollapsibleCardSection>
        <CodeBlock code="select 1;" language="sql" filename="query.sql" showLineNumbers />
        <SimpleCodeBlock code="npm run build" language="bash" />
        <Toc
          items={[
            { id: 'overview', label: 'Overview', level: 2 },
            { id: 'details', label: 'Details', level: 3 },
          ]}
          activeId="overview"
          onSelect={onSelect}
        />
        <SidePanel
          open
          onClose={onClose}
          title="Edit Policy"
          footer={
            <button tabIndex={0} type="button">
              Save
            </button>
          }
        >
          <div>Policy body</div>
        </SidePanel>
      </div>,
    );
    expect(screen.getByText('Connection Pooler')).toBeTruthy();
    expect(screen.queryByText('SSL Certs')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Advanced SSL/i }));
    expect(screen.getByText('SSL Certs')).toBeTruthy();
    expect(screen.getByText('query.sql')).toBeTruthy();
    expect(screen.getByText('npm run build')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Details' }));
    expect(onSelect).toHaveBeenCalledWith('details');
    expect(screen.getByRole('dialog', { name: 'Edit Policy' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

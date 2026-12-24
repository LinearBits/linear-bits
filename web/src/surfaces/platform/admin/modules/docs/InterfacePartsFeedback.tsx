import { useState } from 'react';
import { InboxIcon } from 'lucide-react';
import {
  Admonition,
  AlertError,
  BannerStack,
  BannerStackCard,
  BannerStackProvider,
  Btn,
  Chip,
  EmptyState,
  ErrorDisplay,
  InfoTooltip,
  LoadingLine,
  LoadingOpacity,
  NoPermission,
  Notice,
  ShimmerLine,
  Skeleton,
  SkeletonText,
  SpotIllustration,
  StateDot,
  StatusIcon,
  SuccessCheck,
  useBannerStack,
} from '@linearbits/sdk/ui';
import { ConnectionDot } from '@linearbits/design/ui/ConnectionDot';
import { SwipeHint } from '@linearbits/design/ui/SwipeHint';
import { Frame, Reveal, UsedIn, type PartGroup } from './InterfacePartsKit';

function BannerButtons() {
  const { addBanner, dismissBanner } = useBannerStack();
  const add = (id: string, title: string, priority: number) =>
    addBanner({
      id,
      priority,
      content: (
        <BannerStackCard
          title={title}
          description="An example. Nothing changes."
          onDismiss={() => dismissBanner(id)}
        />
      ),
    });
  return (
    <div className="flex flex-wrap gap-2 p-3">
      <Btn
        size="sm"
        variant="ghost"
        onClick={() => add('example-hours', 'New opening hours on Monday', 1)}
      >
        Add a banner
      </Btn>
      <Btn
        size="sm"
        variant="ghost"
        onClick={() => add('example-payment', 'Card payments are paused', 2)}
      >
        Add an urgent one
      </Btn>
    </div>
  );
}

function DismissibleNotice() {
  const [open, setOpen] = useState(true);
  return open ? (
    <div className="w-full max-w-sm">
      <Notice
        badge="New"
        title="Count stock by scanning"
        description="Scan a shelf and the count fills itself in."
        actions={
          <Btn size="xs" variant="ghost">
            See how
          </Btn>
        }
        onDismiss={() => setOpen(false)}
        compact
      />
    </div>
  ) : (
    <Btn size="sm" variant="ghost" onClick={() => setOpen(true)}>
      Bring the notice back
    </Btn>
  );
}

function ReplayedCheck() {
  const [run, setRun] = useState(0);
  return (
    <>
      <SuccessCheck key={run} size={24} label="Order placed" />
      <Btn size="sm" variant="quiet" onClick={() => setRun((current) => current + 1)}>
        Draw it again
      </Btn>
    </>
  );
}

function ReplayedHint() {
  const [run, setRun] = useState(0);
  return (
    <>
      <Btn size="sm" variant="ghost" onClick={() => setRun((current) => current + 1)}>
        Show the hint
      </Btn>
      {run > 0 ? <SwipeHint key={run} message="Swipe up for the next card" /> : null}
    </>
  );
}

function RefreshedOrders() {
  const [loading, setLoading] = useState(false);
  return (
    <div className="grid w-full gap-2">
      <Frame>
        <ShimmerLine active={loading} reserveSpace label="Refreshing example orders" />
        <LoadingOpacity loading={loading} inert>
          <p className="m-0 p-3 text-sm text-ink">12 orders waiting to be packed</p>
        </LoadingOpacity>
      </Frame>
      <Btn
        size="sm"
        variant="ghost"
        className="justify-self-start"
        onClick={() => setLoading((current) => !current)}
      >
        {loading ? 'Finish refreshing' : 'Refresh'}
      </Btn>
    </div>
  );
}

function RefreshedPanel() {
  const [loading, setLoading] = useState(false);
  return (
    <div className="grid w-full gap-2">
      <Frame>
        <LoadingLine loading={loading} label="Refreshing the example panel" />
        <p className="m-0 p-3 text-sm text-ink">Stock counted this morning</p>
      </Frame>
      <Btn
        size="sm"
        variant="ghost"
        className="justify-self-start"
        onClick={() => setLoading((current) => !current)}
      >
        {loading ? 'Finish refreshing' : 'Refresh'}
      </Btn>
    </div>
  );
}

export const FEEDBACK_PARTS: PartGroup = {
  title: 'Feedback',
  parts: [
    {
      name: 'Admonition',
      files: ['Admonition'],
      rule: 'A note beside the thing it is about. It stays until the cause is gone. For the result of an action, use a toast.',
      example: (
        <div className="grid w-full gap-2">
          <Admonition type="note" title="Prices include tax" />
          <Admonition
            type="warning"
            title="Three items have no price"
            description="They stay hidden from the shop until you add one."
            actions={
              <Btn size="xs" variant="ghost">
                Add prices
              </Btn>
            }
          />
        </div>
      ),
    },
    {
      name: 'AlertError',
      files: ['AlertError'],
      rule: 'Something failed and support may need the details. It says what to do next and copies the diagnostics.',
      example: (
        <Reveal label="Show a failed load">
          <AlertError
            subject="Could not load example orders"
            error="The connection timed out"
            requestId="example-request-1"
          />
        </Reveal>
      ),
    },
    {
      name: 'ErrorDisplay',
      files: ['StatePanels'],
      rule: 'A failure whose own message helps, such as a rejected query or import. For anything else, use AlertError.',
      example: (
        <Reveal label="Show a failed import">
          <ErrorDisplay
            title="The import stopped at row 14"
            errorMessage="Row 14: price must be a number, got “twelve”"
          >
            Fix the row, then import the file again.
          </ErrorDisplay>
        </Reveal>
      ),
    },
    {
      name: 'NoPermission',
      files: ['NoPermission'],
      rule: 'The page exists but this person may not use it: name what is blocked and who can help.',
      example: (
        <Reveal label="Show a blocked page">
          <NoPermission resourceText="view example payouts" permission="example.payouts.read" />
        </Reveal>
      ),
    },
    {
      name: 'EmptyState',
      files: ['EmptyState', 'feedback'],
      rule: 'A small panel or card with nothing in it. For the first visit to a whole page, use EmptyStatePresentational.',
      example: (
        <>
          <Frame>
            <EmptyState
              illustration="empty-inbox"
              title="No messages today"
              hint="New customer messages show up here."
            />
          </Frame>
          <Frame>
            <EmptyState
              layout="inline"
              icon={<InboxIcon aria-hidden="true" />}
              title="No messages today"
            />
          </Frame>
        </>
      ),
    },
    {
      name: 'SpotIllustration',
      files: ['SpotIllustration'],
      rule: 'The small drawing inside an empty or missing state. Never decoration elsewhere.',
      example: (
        <>
          <SpotIllustration name="empty-table" size="sm" />
          <SpotIllustration name="empty-search" size="sm" />
          <SpotIllustration name="empty-calendar" size="sm" />
          <SpotIllustration name="not-found" size="sm" />
        </>
      ),
    },
    {
      name: 'Notice',
      files: ['Notice'],
      rule: 'Announces something new or worth trying, and can be dismissed. For a problem, use Admonition.',
      example: <DismissibleNotice />,
    },
    {
      name: 'BannerCard',
      files: ['BannerCard'],
      rule: 'The shell that Notice draws itself in. Use Notice, not this.',
      example: <UsedIn>inside every Notice, such as the one on the signed-out profile page</UsedIn>,
    },
    {
      name: 'BannerStack',
      files: ['BannerStack'],
      rule: 'News for the whole workspace, stacked in the corner with the most urgent in front. Hover or focus opens the stack.',
      example: (
        <BannerStackProvider>
          <Frame className="h-56">
            <BannerButtons />
            <BannerStack />
          </Frame>
        </BannerStackProvider>
      ),
    },
    {
      name: 'Chip',
      files: ['Chip'],
      rule: 'A short label or status on a row or a title. It is never a button.',
      example: (
        <>
          <Chip>Wholesale</Chip>
          <Chip tone="good">Paid</Chip>
          <Chip tone="warn">Due soon</Chip>
          <Chip tone="bad">Overdue</Chip>
          <Chip tone="muted" mono>
            B2
          </Chip>
        </>
      ),
    },
    {
      name: 'StateDot',
      files: ['StateDot'],
      rule: 'The state of something that runs, with its word beside it. Pulse only while it is changing.',
      example: (
        <div className="flex flex-wrap gap-4">
          <StateDot tone="good" label="Running" />
          <StateDot tone="accent" label="Starting" pulse />
          <StateDot tone="muted" label="Stopped" />
        </div>
      ),
    },
    {
      name: 'StatusIcon',
      files: ['StateDot'],
      rule: 'The result of one step in a list of steps. Give it a label when no word stands beside it.',
      example: (
        <>
          <StatusIcon status="success" label="Done" />
          <StatusIcon status="warning" label="Needs a look" />
          <StatusIcon status="error" label="Failed" />
          <StatusIcon status="pending" label="Waiting" spinPending={false} />
        </>
      ),
    },
    {
      name: 'ConnectionDot',
      files: ['ConnectionDot'],
      rule: 'Whether a live room is connected. Screen readers skip the dot, so always write the state beside it.',
      example: (
        <div className="flex flex-wrap gap-4 text-sm text-ink2">
          <span className="inline-flex items-center gap-2">
            <ConnectionDot status="open" /> Connected
          </span>
          <span className="inline-flex items-center gap-2">
            <ConnectionDot status="connecting" /> Reconnecting
          </span>
          <span className="inline-flex items-center gap-2">
            <ConnectionDot status="closed" /> Offline
          </span>
        </div>
      ),
    },
    {
      name: 'SuccessCheck',
      files: ['SuccessCheck'],
      rule: 'Marks the end of something that took effort. It draws itself once, or stands still for reduced motion.',
      example: <ReplayedCheck />,
    },
    {
      name: 'InfoTooltip',
      files: ['ChromePolish'],
      rule: 'Explains a term beside a label. Anything people must know to go on belongs on the page, not in here.',
      example: (
        <span className="inline-flex items-center gap-1.5 text-sm text-ink">
          Reorder point
          <InfoTooltip label="About the reorder point">
            The stock level at which a new order is suggested.
          </InfoTooltip>
        </span>
      ),
    },
    {
      name: 'SwipeHint',
      files: ['SwipeHint'],
      rule: 'Teaches a swipe the first time someone meets it, then fades. Show it once per person.',
      example: <ReplayedHint />,
    },
    {
      name: 'Skeleton',
      files: ['Skeleton'],
      rule: 'Holds the shape of content on its first load, so nothing jumps. For a refresh, keep the content and use LoadingOpacity.',
      example: (
        <div className="flex w-full items-center gap-3">
          <Skeleton variant="circle" className="size-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <SkeletonText lines={2} />
          </div>
        </div>
      ),
    },
    {
      name: 'LoadingOpacity and ShimmerLine',
      files: ['LoadingOpacity'],
      rule: 'Content that is being fetched again: dim it in place and run a line along the top. Nothing moves.',
      example: <RefreshedOrders />,
    },
    {
      name: 'LoadingLine',
      files: ['ChromePolish'],
      rule: 'A thinner line for the top of a header, a panel or a table when the content stays readable.',
      example: <RefreshedPanel />,
    },
  ],
};

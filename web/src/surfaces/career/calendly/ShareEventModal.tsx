import { Suspense, lazy, useId, useState } from 'react';
import { Code2Icon, Link2Icon, MailIcon, QrCodeIcon } from 'lucide-react';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { Tabs, tabPanelProps, type TabItem } from '@linearbits/sdk/ui';
import type { CalendlyEventType } from '@/platform';
import { CalLoading, publicBookingUrl } from './calendlyUi';
import { ShareEmbedTab } from './share/ShareEmbedTab';
import { ShareLinkTab } from './share/ShareLinkTab';
import { ShareQrTab } from './share/ShareQrTab';
import { withParams } from './share/bookingLink';
import type { KeptInvites } from './share/ShareInviteTab';

const ShareInviteTab = lazy(() =>
  import('./share/ShareInviteTab').then((module) => ({ default: module.ShareInviteTab })),
);

type ShareTab = 'link' | 'email' | 'embed' | 'qr';

const TABS: readonly TabItem<ShareTab>[] = [
  { id: 'link', label: 'Direct link', icon: <Link2Icon aria-hidden="true" className="size-3.5" /> },
  {
    id: 'email',
    label: 'Email invite',
    icon: <MailIcon aria-hidden="true" className="size-3.5" />,
  },
  {
    id: 'embed',
    label: 'Website embed',
    icon: <Code2Icon aria-hidden="true" className="size-3.5" />,
  },
  { id: 'qr', label: 'QR Code', icon: <QrCodeIcon aria-hidden="true" className="size-3.5" /> },
];

export function ShareEventModal({
  open,
  eventType,
  onClose,
  keptInvites,
}: {
  open: boolean;
  eventType: CalendlyEventType | null;
  onClose: () => void;
  keptInvites?: KeptInvites;
}) {
  const [tab, setTab] = useState<ShareTab>('link');
  // From then on it stays, hidden: the message being written survives a look at another tab.
  const [inviteOpened, setInviteOpened] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const titleId = useId();
  const tabsId = useId();

  if (!open || !eventType) return null;

  const baseUrl = publicBookingUrl(eventType.publicToken);
  const bookingUrl = withParams(baseUrl, { name: guestName, email: guestEmail });

  return (
    <SectionedDialog open onClose={onClose} size="large" labelledBy={titleId}>
      <DialogHeader
        id={titleId}
        title={`Share ${eventType.title}`}
        description={`${eventType.durationMinutes} minutes. Send the link, a message, a website button or a QR code.`}
        onClose={onClose}
        closeLabel="Close share options"
      />
      <div className="shrink-0 px-4 pt-2">
        <Tabs
          items={TABS}
          value={tab}
          onChange={(next) => {
            setTab(next);
            if (next === 'email') setInviteOpened(true);
          }}
          idPrefix={tabsId}
          aria-label="Share options"
          className="flex w-full"
        />
      </div>
      <div {...tabPanelProps(tabsId, tab)} className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'link' ? (
          <ShareLinkTab
            bookingUrl={bookingUrl}
            guestName={guestName}
            guestEmail={guestEmail}
            onGuestName={setGuestName}
            onGuestEmail={setGuestEmail}
          />
        ) : null}
        {inviteOpened ? (
          <div hidden={tab !== 'email'}>
            <Suspense fallback={<CalLoading />}>
              <ShareInviteTab
                eventType={eventType}
                bookingUrl={bookingUrl}
                guestName={guestName}
                guestEmail={guestEmail}
                kept={keptInvites}
              />
            </Suspense>
          </div>
        ) : null}
        {tab === 'embed' ? (
          <ShareEmbedTab
            title={eventType.title}
            color={eventType.color}
            baseUrl={baseUrl}
            bookingUrl={bookingUrl}
          />
        ) : null}
        {tab === 'qr' ? <ShareQrTab title={eventType.title} bookingUrl={bookingUrl} /> : null}
      </div>
      <DialogFooter>
        <Btn onClick={onClose}>Done</Btn>
      </DialogFooter>
    </SectionedDialog>
  );
}

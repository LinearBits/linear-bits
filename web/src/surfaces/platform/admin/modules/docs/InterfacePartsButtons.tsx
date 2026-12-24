import { useState } from 'react';
import {
  BookmarkCheckIcon,
  BookmarkIcon,
  ChevronDownIcon,
  PencilIcon,
  PrinterIcon,
} from 'lucide-react';
import {
  Btn,
  Button,
  ButtonGroup,
  ButtonTooltip,
  CopyButton,
  CrossfadeIcon,
  DocsButton,
  ExportMenu,
  FloatingPlate,
  KeyboardShortcut,
  LiveButton,
  ShortcutBadge,
  ShortcutTooltip,
  TextLink,
  ToggleGroup,
  ToggleGroupItem,
  type ExportRow,
} from '@linearbits/sdk/ui';
import type { PartGroup } from './InterfacePartsKit';

const COLUMN_NAMES =
  'order_number, customer_note, picked_at, packed_at, shipped_at, delivered_at, returned_at';

const STOCK: readonly ExportRow[] = [
  { item: 'Paper towels', aisle: 'A1', onHand: 42 },
  { item: 'Dish soap', aisle: 'A1', onHand: 17 },
  { item: 'Light bulbs', aisle: 'C4', onHand: 8 },
];

function BusyButton() {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Btn size="sm" variant="primary" loading={busy} onClick={() => setBusy(true)}>
        Save order
      </Btn>
      <Btn size="sm" variant="ghost">
        Print
      </Btn>
      <Btn size="sm" variant="quiet" disabled={!busy} onClick={() => setBusy(false)}>
        Stop saving
      </Btn>
      <Btn size="sm" variant="danger">
        Delete order
      </Btn>
    </>
  );
}

function SavedIcon() {
  const [saved, setSaved] = useState(false);
  return (
    <Btn
      size="sm"
      aria-pressed={saved}
      onClick={() => setSaved((current) => !current)}
      icon={
        <CrossfadeIcon
          a={<BookmarkIcon size={14} aria-hidden="true" />}
          b={<BookmarkCheckIcon size={14} aria-hidden="true" />}
          active={saved}
        />
      }
    >
      Saved
    </Btn>
  );
}

function LiveOrders() {
  const [live, setLive] = useState(false);
  const [checks, setChecks] = useState(0);
  return (
    <>
      <LiveButton
        live={live}
        onToggle={setLive}
        onRefresh={() => setChecks((current) => current + 1)}
        intervalMs={5000}
      />
      <span className="self-center text-[12px] tabular-nums text-ink3">
        Orders checked: {checks}
      </span>
    </>
  );
}

function ColumnToggles() {
  const [columns, setColumns] = useState<readonly string[]>(['price']);
  return (
    <ToggleGroup
      type="multiple"
      size="sm"
      value={columns}
      onValueChange={setColumns}
      aria-label="Columns to show"
    >
      <ToggleGroupItem value="price" tabIndex={0}>
        Price
      </ToggleGroupItem>
      <ToggleGroupItem value="stock" tabIndex={0}>
        Stock
      </ToggleGroupItem>
      <ToggleGroupItem value="aisle" tabIndex={0}>
        Aisle
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export const BUTTON_PARTS: PartGroup = {
  title: 'Buttons and links',
  parts: [
    {
      name: 'Btn',
      files: ['formControls'],
      rule: 'The button for almost everything. One primary per page, danger for what deletes, and loading while the action runs so it cannot run twice.',
      example: <BusyButton />,
    },
    {
      name: 'Button',
      files: ['formControls'],
      rule: 'The same button with more looks and sizes. Use it when Btn lacks one, such as an outline, a warning or a link that looks like a button.',
      example: (
        <>
          <Button size="sm" variant="default">
            Default
          </Button>
          <Button size="sm" variant="outline">
            Outline
          </Button>
          <Button size="sm" variant="dashed">
            Add a filter
          </Button>
          <Button size="sm" variant="warning">
            Pause orders
          </Button>
        </>
      ),
    },
    {
      name: 'ButtonGroup',
      files: ['ButtonGroup'],
      rule: 'Joins buttons that belong to one action. For a choice between views, use ToggleGroup.',
      example: (
        <ButtonGroup aria-label="Print receipt">
          <Button size="sm" variant="default">
            Print receipt
          </Button>
          <Button size="sm" variant="default" aria-label="More print options">
            <ChevronDownIcon size={14} aria-hidden="true" />
          </Button>
        </ButtonGroup>
      ),
    },
    {
      name: 'ToggleGroup, several at once',
      files: ['ToggleGroup'],
      rule: 'Set type to multiple when more than one choice can be on. For a long list of choices, use MultiSelect.',
      example: <ColumnToggles />,
    },
    {
      name: 'CopyButton',
      files: ['CopyButton'],
      rule: 'Copies a value and confirms it in place, so no toast is needed. For a value in a field, use DataInput.',
      example: (
        <>
          <CopyButton text="ORDER-1042" copyLabel="Copy order number" />
          <CopyButton text="ORDER-1042" iconOnly aria-label="Copy order number, icon only" />
        </>
      ),
    },
    {
      name: 'ExportMenu',
      files: ['ExportMenu'],
      rule: 'Lets people take a table with them: copied as Markdown, JSON or CSV, or saved as a CSV file.',
      example: (
        <ExportMenu
          getRows={() => STOCK}
          fileName="example-stock"
          accessibleLabel="Export example stock"
        />
      ),
    },
    {
      name: 'LiveButton',
      files: ['LiveButton'],
      rule: 'Turns repeated refreshing on and off for logs, queues and feeds. For one refresh, use a plain button.',
      example: <LiveOrders />,
    },
    {
      name: 'ButtonTooltip',
      files: ['ShortcutTooltip'],
      rule: 'For icon-only buttons. The tooltip shows the name and the shortcut, and screen readers get both.',
      example: (
        <>
          <ButtonTooltip
            tooltip="Edit order"
            shortcut={['e']}
            icon={<PencilIcon size={14} aria-hidden="true" />}
          />
          <ButtonTooltip
            tooltip="Print order"
            shortcut={['mod', 'p']}
            icon={<PrinterIcon size={14} aria-hidden="true" />}
          />
        </>
      ),
    },
    {
      name: 'ShortcutTooltip and ShortcutBadge',
      files: ['ShortcutTooltip'],
      rule: 'ShortcutTooltip adds a name and keys to any control. ShortcutBadge shows only the keys, named for the visitor’s own computer.',
      example: (
        <>
          <ShortcutTooltip label="Find an order" keys={['mod', 'f']}>
            <Btn size="sm" variant="ghost">
              Find
            </Btn>
          </ShortcutTooltip>
          <ShortcutBadge keys={['mod', 'f']} className="self-center" />
          <ShortcutBadge keys={[['g'], ['o']]} variant="keycaps" className="self-center" />
        </>
      ),
    },
    {
      name: 'KeyboardShortcut',
      files: ['ChromePolish'],
      rule: 'Draws keys inside a menu row or a hint. To name a control and its keys together, use ShortcutTooltip.',
      example: (
        <>
          <KeyboardShortcut keys={['Shift', 'N']} />
          <KeyboardShortcut keys={['Shift', 'N']} variant="keycaps" />
          <KeyboardShortcut keys={['Shift', 'N']} variant="inline" />
        </>
      ),
    },
    {
      name: 'CrossfadeIcon',
      files: ['CrossfadeIcon'],
      rule: 'Swaps one icon for another when a button changes state, without moving anything around it.',
      example: <SavedIcon />,
    },
    {
      name: 'TextLink',
      files: ['TextLink'],
      rule: 'A link inside a sentence. It marks itself when it leaves the app. For a step that does something, use a button.',
      example: (
        <p id="interface-text-link" className="m-0 text-sm text-ink2">
          Stay on <TextLink href="#interface-text-link">this line</TextLink> or open an{' '}
          <TextLink href="https://example.com">example site</TextLink>.
        </p>
      ),
    },
    {
      name: 'DocsButton',
      files: ['DocsButton'],
      rule: 'Opens the guide for the page it sits on, in a new tab. Give it a topic so screen readers say which guide.',
      example: <DocsButton href="https://example.com" topic="Example guide" />,
    },
    {
      name: 'FloatingPlate',
      files: ['FloatingPlate'],
      rule: 'A solid plate behind a control that floats over code, a table or an image, so what is under it does not show through.',
      example: (
        <div className="relative w-full min-w-0 rounded-md border border-edge bg-panel p-3">
          <p className="m-0 truncate font-mono text-[12px] text-ink3">{COLUMN_NAMES}</p>
          <FloatingPlate className="absolute end-1.5 top-1.5">
            <CopyButton text={COLUMN_NAMES} size="xs" iconOnly aria-label="Copy column names" />
          </FloatingPlate>
        </div>
      ),
    },
  ],
};

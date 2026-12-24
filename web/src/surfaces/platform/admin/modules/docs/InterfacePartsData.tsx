import { useState } from 'react';
import { LayoutGridIcon, ListIcon } from 'lucide-react';
import {
  AuditDiffViewer,
  Btn,
  Button,
  ConfirmationModal,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogSectionSeparator,
  MultipleCodeBlock,
  RawJsonView,
  SectionedDialog,
  TraceWaterfall,
  type TraceSpan,
} from '@linearbits/sdk/ui';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import {
  FeatureSelectorPopover,
  type FeatureGroup,
} from '@linearbits/design/ui/FeatureSelectorPopover';
import {
  PopoverMenuPanel,
  popoverMenuItemClass,
  usePopoverMenu,
} from '@linearbits/design/ui/popoverMenu';
import type { PartGroup } from './InterfacePartsKit';

function PriceDialog() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Btn size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Compare prices
      </Btn>
      <SectionedDialog
        open={open}
        onClose={close}
        size="small"
        labelledBy="interface-prices-title"
        describedBy="interface-prices-about"
      >
        <DialogHeader
          id="interface-prices-title"
          title="Compare prices"
          description="An example. Nothing changes."
          descriptionId="interface-prices-about"
          onClose={close}
        />
        <DialogSection>
          <p className="m-0 text-sm text-ink">One box: $12</p>
        </DialogSection>
        <DialogSectionSeparator />
        <DialogSection>
          <p className="m-0 text-sm text-ink">Ten boxes: $108</p>
        </DialogSection>
        <DialogFooter>
          <Btn size="sm" variant="primary" onClick={close}>
            Done
          </Btn>
        </DialogFooter>
      </SectionedDialog>
    </>
  );
}

function PauseOrders() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Btn size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Pause online orders
      </Btn>
      <ConfirmationModal
        open={open}
        onCancel={close}
        onConfirm={close}
        variant="warning"
        title="Pause online orders?"
        confirmLabel="Pause online orders"
        alert={{ type: 'warning', title: 'Customers see “Back soon” until you resume' }}
      >
        <p className="m-0 text-sm text-ink2">
          Orders already placed are not affected. This is an example, so nothing is paused.
        </p>
      </ConfirmationModal>
    </>
  );
}

const ORDER_ACTIONS = ['Print label', 'Add a note', 'Mark as packed'] as const;

function OrderMenu() {
  const menu = usePopoverMenu({ width: 192 });
  const [chosen, setChosen] = useState('');
  return (
    <>
      <Button
        ref={menu.anchorRef}
        tabIndex={0}
        size="sm"
        variant="default"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onClick={menu.toggle}
      >
        Order actions
      </Button>
      <PopoverMenuPanel menu={menu} role="menu" aria-label="Example order actions" className="py-1">
        {ORDER_ACTIONS.map((action) => (
          <button
            key={action}
            type="button"
            tabIndex={0}
            role="menuitem"
            onClick={() => {
              setChosen(action);
              menu.close();
            }}
            className={popoverMenuItemClass()}
          >
            {action}
          </button>
        ))}
      </PopoverMenuPanel>
      <span role="status" className="self-center text-[12px] text-ink3">
        {chosen === '' ? 'Nothing runs for real' : `You chose: ${chosen}`}
      </span>
    </>
  );
}

const COUNT_MODES: readonly FeatureGroup[] = [
  {
    label: 'How to count',
    options: [
      {
        id: 'shelf',
        icon: <ListIcon size={16} aria-hidden="true" />,
        title: 'By shelf',
        subtitle: 'One place at a time',
        detailTitle: 'Count by shelf',
        detailDescription: 'Walk the store in order and count what each shelf holds.',
      },
      {
        id: 'item',
        icon: <LayoutGridIcon size={16} aria-hidden="true" />,
        title: 'By item',
        subtitle: 'One product at a time',
        detailTitle: 'Count by item',
        detailDescription: 'Pick a product and count it everywhere it is kept.',
      },
    ],
  },
];

function CountMode() {
  const [mode, setMode] = useState('shelf');
  return (
    <FeatureSelectorPopover
      groups={COUNT_MODES}
      value={mode}
      onChange={setMode}
      panelTitle="Counting mode"
      triggerAriaLabel="Choose the example counting mode"
    />
  );
}

export const DIALOG_PARTS: PartGroup = {
  title: 'Dialogs and menus',
  parts: [
    {
      name: 'SectionedDialog',
      files: ['SectionedDialog'],
      rule: 'The shell for a short, focused dialog with a header, sections and a footer. For a long form, use Sheet. For a yes or no, use ConfirmDialog.',
      example: <PriceDialog />,
    },
    {
      name: 'ConfirmationModal',
      files: ['ConfirmationModal'],
      rule: 'A confirmation that needs a warning or some context first. If one sentence is enough, use ConfirmDialog.',
      example: <PauseOrders />,
    },
    {
      name: 'PopoverMenuPanel',
      files: ['popoverMenu'],
      rule: 'A menu under a button, opened with usePopoverMenu. Arrow keys move, Escape closes, and focus returns to the button.',
      example: <OrderMenu />,
    },
    {
      name: 'FeatureSelectorPopover',
      files: ['FeatureSelectorPopover'],
      rule: 'A choice between a few modes that need explaining, with details for the one you point at. For plain choices, use a menu.',
      example: <CountMode />,
    },
  ],
};

const EXAMPLE_CODE = `const total = items.reduce(
  (sum, item) => sum + item.price,
  0,
);`;

const TRACE: readonly TraceSpan[] = [
  { id: 'order', parentId: null, name: 'Place order', startMs: 0, endMs: 420, status: 'ok' },
  {
    id: 'stock',
    parentId: 'order',
    name: 'Reserve stock',
    startMs: 20,
    endMs: 140,
    status: 'ok',
    attributes: { items: 3 },
  },
  {
    id: 'label',
    parentId: 'order',
    name: 'Print label',
    startMs: 150,
    endMs: 400,
    status: 'error',
    attributes: { reason: 'Printer is out of paper' },
  },
];

export const DATA_PARTS: PartGroup = {
  title: 'Code and data',
  parts: [
    {
      name: 'CodeBlock',
      files: ['CodeBlock'],
      rule: 'Code or a command to read and copy. For the same thing in several languages, use MultipleCodeBlock.',
      example: (
        <CodeBlock
          code={EXAMPLE_CODE}
          language="ts"
          filename="total.ts"
          showLineNumbers
          className="w-full"
        />
      ),
    },
    {
      name: 'MultipleCodeBlock',
      files: ['MultipleCodeBlock'],
      rule: 'One example in several languages or tools, a tab for each. Give it a storage key to remember the choice.',
      example: (
        <MultipleCodeBlock
          tabListLabel="Example install commands"
          files={[
            { name: 'npm', language: 'sh', code: 'npm install example-package' },
            { name: 'pnpm', language: 'sh', code: 'pnpm add example-package' },
          ]}
          className="w-full"
        />
      ),
    },
    {
      name: 'RawJsonView',
      files: ['RawJsonView'],
      rule: 'The raw data behind a record, for people who debug. Show the readable fields first.',
      example: (
        <RawJsonView
          data={{ order: 1042, status: 'packed', items: [{ item: 'Dish soap', count: 2 }] }}
          className="w-full"
        />
      ),
    },
    {
      name: 'AuditDiffViewer',
      files: ['AuditDiffViewer'],
      rule: 'What a change did, before and after, field by field. Use it in history and audit logs.',
      example: (
        <AuditDiffViewer
          title="Example price change"
          fields={[
            { path: 'price', label: 'Price', before: 12, after: 14 },
            { path: 'aisle', label: 'Aisle', before: 'A1', after: 'B2' },
          ]}
          className="w-full"
        />
      ),
    },
    {
      name: 'TraceWaterfall',
      files: ['TraceWaterfall'],
      rule: 'What ran inside one request or job, in order, and how long each step took. Select a step for its details.',
      example: <TraceWaterfall spans={TRACE} label="Example order" className="w-full" />,
    },
  ],
};

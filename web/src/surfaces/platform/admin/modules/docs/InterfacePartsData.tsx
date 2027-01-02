import { useId, useMemo, useState } from 'react';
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
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  RawJsonView,
  SectionedDialog,
  useDialogTabs,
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

function SteppedDialogPreview() {
  const idPrefix = useId();
  const tabIds = useMemo(() => ['details', 'rules', 'limits'] as const, []);
  const tabs = useDialogTabs(tabIds);
  const labels = { details: 'Details', rules: 'Eligibility', limits: 'Limits' } as const;
  return (
    <div className="w-full max-w-md overflow-hidden rounded-[var(--radius)] border border-edge bg-panel">
      <DialogStepTabs
        idPrefix={idPrefix}
        aria-label="Example form sections"
        value={tabs.activeTab}
        onChange={tabs.setActiveTab}
        items={[
          { id: 'details', label: 'Details', description: 'Ready', status: 'complete' },
          { id: 'rules', label: 'Eligibility', description: '1 required', status: 'warning' },
          { id: 'limits', label: 'Limits', description: 'Optional', status: 'optional' },
        ]}
      />
      <div className="p-3 text-xs text-ink2" {...dialogTabPanelProps(idPrefix, tabs.activeTab)}>
        Editing {labels[tabs.activeTab].toLowerCase()} fields.
      </div>
      <div className="border-t border-edge bg-surface-75 px-3 py-2">
        <DialogStepFooter
          stepIndex={tabs.stepIndex}
          stepCount={tabs.stepCount}
          nextStepLabel={tabs.nextTabId ? labels[tabs.nextTabId] : undefined}
          onBack={tabs.goBack}
          onNext={tabs.goNext}
          onSubmit={() => tabs.reset()}
          submitLabel="Create"
        />
      </div>
    </div>
  );
}

export const DIALOG_PARTS: PartGroup = {
  title: 'Dialogs and menus',
  parts: [
    {
      name: 'SectionedDialog',
      files: [
        'SectionedDialog',
        'DialogChrome',
        'DialogStudio',
        'DialogStudioChoices',
        'DialogStudioTemplates',
        'SidePanel',
      ],
      rule: 'The shell for a short, focused dialog with a header, sections and a footer. For a long form, use Sheet. For a yes or no, use ConfirmDialog.',
      example: <PriceDialog />,
    },
    {
      name: 'DialogStepTabs',
      files: ['DialogStudioTabs'],
      rule: 'Flush architectural tab strip paired with DialogStepFooter (Back / Next / Create) for long multi-section create dialogs and sheets. Keep short 2–5 field forms single-view.',
      example: <SteppedDialogPreview />,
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

export const DATA_PARTS: PartGroup = {
  title: 'Code and data',
  parts: [
    {
      name: 'CodeBlock',
      files: ['CodeBlock'],
      rule: 'Code or a command to read and copy.',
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
  ],
};

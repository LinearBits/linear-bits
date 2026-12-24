import { useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SquarePlusIcon } from 'lucide-react';
import {
  Btn,
  ConfirmDialog,
  EmptyStatePresentational,
  Field,
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormCardHeader,
  FormItemLayout,
  Sheet,
  SheetCancel,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableRowEmpty,
  Tabs,
  TextConfirmDialog,
  TextInput,
  ToggleGroup,
  ToggleGroupItem,
  tabPanelProps,
  useToast,
} from '@linearbits/sdk/ui';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { DocSection } from './docsPrimitives';

const PAGE_TYPES = [
  ['Settings', 'small', 48, 'One column of cards. Each card saves itself.'],
  ['List', 'default', 75, 'Filters on the left of one row, New at its right end, then the table.'],
  ['Detail', 'default', 75, 'The record, with related work beside it.'],
  ['Workspace', 'full', 120, 'A board, editor or canvas that uses the whole window.'],
] as const;

const HEADER_TABS: readonly AdminTabOption<'overview' | 'history'>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
];

const PANEL_TABS = [
  { id: 'details', label: 'Details' },
  { id: 'files', label: 'Files' },
] as const;
type PanelTab = (typeof PANEL_TABS)[number]['id'];

function Part({
  name,
  rule,
  children,
}: {
  readonly name: string;
  readonly rule: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <li className="grid gap-3 border-t border-edge py-4 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
      <div>
        <h3 className="m-0 font-mono text-xs font-medium text-ink">{name}</h3>
        <p className="mb-0 mt-1 text-sm leading-6 text-ink2">{rule}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-start gap-2">{children}</div>
    </li>
  );
}

function PageTypes() {
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {PAGE_TYPES.map(([label, size, width, rule]) => (
        <li key={size}>
          <div
            className="rounded-md border border-edge bg-panel px-3 py-2"
            style={{ width: `${(width / 120) * 100}%` }}
          >
            <span className="text-sm font-medium text-ink">{label}</span>{' '}
            <code className="font-mono text-xs text-ink3">size=&quot;{size}&quot;</code>
          </div>
          <p className="mb-0 mt-1 text-xs text-ink2">{rule}</p>
        </li>
      ))}
    </ul>
  );
}

function Dialogs() {
  const [asking, setAsking] = useState<'confirm' | 'typed' | null>(null);
  const [archived, setArchived] = useState(false);
  const toast = useToast();
  const close = () => setAsking(null);
  return (
    <>
      <Part name="Undo toast" rule="Easy to put back: do it at once and offer Undo. Ask nothing.">
        <Btn
          size="sm"
          variant="ghost"
          disabled={archived}
          onClick={() => {
            setArchived(true);
            toast.push('Order archived', 'good', {
              label: 'Undo',
              onClick: () => setArchived(false),
            });
          }}
        >
          {archived ? 'Archived' : 'Archive order'}
        </Btn>
      </Part>
      <Part
        name="ConfirmDialog"
        rule="Takes work to put back: name the thing and what happens. The button repeats the action."
      >
        <Btn size="sm" variant="ghost" onClick={() => setAsking('confirm')}>
          Delete draft
        </Btn>
      </Part>
      <Part
        name="TextConfirmDialog"
        rule="Gone for good, or many people lose it: ask for the name to be typed."
      >
        <Btn size="sm" variant="danger" onClick={() => setAsking('typed')}>
          Delete workspace
        </Btn>
      </Part>
      <ConfirmDialog
        open={asking === 'confirm'}
        title="Delete draft?"
        body="This is an example. Nothing is deleted."
        confirmLabel="Delete draft"
        onConfirm={close}
        onClose={close}
      />
      <TextConfirmDialog
        open={asking === 'typed'}
        title="Delete workspace?"
        description="This is an example. Nothing is deleted."
        confirmString="Example workspace"
        confirmLabel="Delete workspace"
        onConfirm={close}
        onClose={close}
      />
    </>
  );
}

function PanelPart() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    setName('');
  };
  return (
    <Part
      name="Sheet"
      rule="Longer forms and details. Pass dirty when it holds a form, and use SheetCancel, so no way out drops edits without asking."
    >
      <Btn ref={opener} size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Edit contact
      </Btn>
      <Sheet
        open={open}
        onClose={close}
        title="Edit contact"
        dirty={name !== ''}
        restoreFocusTo={opener}
        footer={
          <>
            <SheetCancel size="sm" />
            <Btn size="sm" variant="primary" disabled={name === ''} onClick={close}>
              Save changes
            </Btn>
          </>
        }
      >
        <Field label="Name" hint="Type something, then press Escape.">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
      </Sheet>
    </Part>
  );
}

function TabKinds() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('example') === 'history' ? 'history' : 'overview';
  const [panel, setPanel] = useState<PanelTab>('details');
  const [range, setRange] = useState('week');
  return (
    <>
      <Part
        name="Header tabs"
        rule="Under the page title. They change the address, so Back, reload and a shared link work."
      >
        <AdminTabs
          id="interface-example"
          label="Example page tabs"
          tabs={HEADER_TABS}
          value={tab}
          onValueChange={(next) =>
            setParams((current) => {
              const updated = new URLSearchParams(current);
              if (next === 'history') updated.set('example', next);
              else updated.delete('example');
              return updated;
            })
          }
        />
        <p
          id={`interface-example-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`interface-example-tab-${tab}`}
          className="m-0 w-full text-xs text-ink3"
        >
          {tab === 'history' ? 'Now at ?example=history' : 'The first tab keeps the plain address'}
        </p>
      </Part>
      <Part name="Tabs" rule="Inside one panel, for parts of the same record. Never a second row.">
        <Tabs
          items={PANEL_TABS}
          value={panel}
          onChange={setPanel}
          idPrefix="interface-panel"
          aria-label="Example panel tabs"
        />
        <p {...tabPanelProps('interface-panel', panel)} className="m-0 w-full text-xs text-ink3">
          {panel === 'files' ? 'The files of this record' : 'The fields of this record'}
        </p>
      </Part>
      <Part name="ToggleGroup" rule="A small choice that changes how the same content is shown.">
        <ToggleGroup type="single" value={range} onValueChange={setRange} aria-label="Range">
          <ToggleGroupItem value="day">Day</ToggleGroupItem>
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
        </ToggleGroup>
      </Part>
    </>
  );
}

function SettingsPart() {
  const [saved, setSaved] = useState('LinearBits');
  const [name, setName] = useState(saved);
  const dirty = name !== saved;
  return (
    <Part
      name="FormCard"
      rule="One card per group: label and help on the left, control on the right, Save in the footer. Save waits for a change; Cancel shows only then."
    >
      <FormCard
        asForm
        aria-label="Example settings"
        className="w-full"
        onSubmit={(event) => {
          event.preventDefault();
          setSaved(name);
        }}
      >
        <FormCardHeader title="Company" />
        <FormCardContent>
          <FormItemLayout
            layout="horizontal"
            label="Name"
            description="Shown on receipts."
            htmlFor="interface-company"
          >
            <TextInput
              id="interface-company"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </FormItemLayout>
        </FormCardContent>
        <FormCardFooter dirty={dirty}>
          {dirty ? (
            <Btn size="sm" variant="quiet" onClick={() => setName(saved)}>
              Cancel
            </Btn>
          ) : null}
          <Btn size="sm" variant="primary" type="submit" disabled={!dirty}>
            Save
          </Btn>
        </FormCardFooter>
      </FormCard>
    </Part>
  );
}

function EmptyStates() {
  return (
    <>
      <Part
        name="EmptyStatePresentational"
        rule="First visit: say what this is for and offer the first step."
      >
        <EmptyStatePresentational
          compact
          icon={SquarePlusIcon}
          title="Add your first supplier"
          description="Suppliers fill in prices and lead times on purchase orders."
        >
          <Btn size="sm" variant="primary">
            New supplier
          </Btn>
        </EmptyStatePresentational>
      </Part>
      <Part
        name="TableRowEmpty"
        rule="Nothing matches: keep the table and offer to clear the filter."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Terms</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRowEmpty colSpan={2} title="No suppliers match “acme”">
              <Btn size="sm" variant="ghost">
                Clear filters
              </Btn>
            </TableRowEmpty>
          </TableBody>
        </Table>
      </Part>
      <Part
        name="Missing record"
        rule="Gone or not yours: say so plainly and link back to the list it came from."
      >
        <EmptyStatePresentational
          title="This supplier no longer exists"
          description="It was deleted, or you no longer have access to it."
        >
          <Btn size="sm" variant="ghost">
            Back to suppliers
          </Btn>
        </EmptyStatePresentational>
      </Part>
    </>
  );
}

const TEXT_LEVELS = [
  ['text-ink', 'Titles and values'],
  ['text-ink2', 'Descriptions and help'],
  ['text-ink3', 'Hints and counts. Never fade it further.'],
] as const;

/** The parts from `@linearbits/sdk/ui` that pages share. `web/DESIGN.md` holds the same rules. */
export function InterfaceParts() {
  return (
    <>
      <DocSection title="Four kinds of page">
        <PageTypes />
      </DocSection>
      <DocSection title="Text and color">
        <ul className="m-0 grid list-none gap-1 p-0">
          {TEXT_LEVELS.map(([token, use]) => (
            <li key={token} className={`${token} text-sm`}>
              <code className="font-mono text-xs">{token}</code> {use}
            </li>
          ))}
        </ul>
        <p className="mb-0 mt-3 text-sm text-ink2">
          The accent marks the one main action and the current place. Status colors only report a
          status.
        </p>
      </DocSection>
      <DocSection title="Panels and dialogs">
        <ul className="m-0 list-none p-0">
          <PanelPart />
          <Dialogs />
        </ul>
      </DocSection>
      <DocSection title="Tabs">
        <ul className="m-0 list-none p-0">
          <TabKinds />
        </ul>
      </DocSection>
      <DocSection title="Settings">
        <ul className="m-0 list-none p-0">
          <SettingsPart />
        </ul>
      </DocSection>
      <DocSection title="Nothing to show">
        <ul className="m-0 list-none p-0">
          <EmptyStates />
        </ul>
      </DocSection>
    </>
  );
}

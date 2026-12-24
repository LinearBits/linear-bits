import { useState } from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import {
  Btn,
  DataInput,
  DisableInteraction,
  Dropzone,
  ExpandingTextArea,
  Field,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputOTP,
  KeyValueFieldArray,
  MultiSelect,
  PasswordStrengthBar,
  RadioGroupCard,
  RadioGroupCardItem,
  RadioGroupStacked,
  RadioGroupStackedItem,
  SelectionListState,
  SingleValueFieldArray,
  TextArea,
  TextInput,
  ToggleGroup,
  ToggleGroupItem,
  createFieldRow,
  createSingleValueRow,
  type DropzoneFileItem,
  type FieldRow,
  type SelectionListStateKind,
  type SingleFieldRow,
} from '@linearbits/sdk/ui';
import type { PartGroup } from './InterfacePartsKit';

const AISLES = [
  { value: 'produce', label: 'Produce' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'frozen', label: 'Frozen' },
  { value: 'household', label: 'Household' },
] as const;

function Fields() {
  const [aisle, setAisle] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="grid w-full gap-3">
      <Field
        label="Aisle"
        required
        hint="A letter and a number, such as B2."
        error={aisle !== '' && !/^[a-z]\d+$/i.test(aisle) ? 'Use a letter, then a number.' : null}
      >
        <TextInput value={aisle} onChange={(event) => setAisle(event.target.value)} />
      </Field>
      <Field label="Shelf note">
        <TextArea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </div>
  );
}

function SearchGroup() {
  const [query, setQuery] = useState('');
  return (
    <InputGroup>
      <InputGroupAddon>
        <SearchIcon size={14} aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Search example stock"
        placeholder="Search stock"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <InputGroupAddon align="inline-end">
        {query === '' ? (
          <InputGroupText>42 in stock</InputGroupText>
        ) : (
          <InputGroupButton
            tabIndex={0}
            aria-label="Clear the search"
            icon={<XIcon aria-hidden="true" />}
            onClick={() => setQuery('')}
          />
        )}
      </InputGroupAddon>
    </InputGroup>
  );
}

function GrowingNote() {
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');
  return (
    <div className="grid w-full gap-2">
      <ExpandingTextArea
        aria-label="Delivery note"
        placeholder="Write a note, then press Enter"
        minRows={1}
        maxRows={5}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onSubmit={(value) => {
          setSent(value);
          setText('');
        }}
      />
      <p role="status" className="m-0 text-[12px] text-ink3">
        {sent === '' ? 'Shift and Enter start a new line' : `Last note: ${sent}`}
      </p>
    </div>
  );
}

function PickupCode() {
  const [code, setCode] = useState('');
  return (
    <InputOTP
      aria-label="Pickup code"
      length={6}
      separatorAfter={3}
      value={code}
      onChange={setCode}
    />
  );
}

function PasswordField() {
  const [password, setPassword] = useState('');
  return (
    <div className="grid w-full gap-2">
      <Field label="Example password" hint="It stays on this page. Do not type a real one.">
        <TextInput
          type="password"
          autoComplete="off"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      <PasswordStrengthBar password={password} showEmpty />
    </div>
  );
}

function AislePicker() {
  const [aisles, setAisles] = useState<readonly string[]>(['produce', 'dairy']);
  return (
    <MultiSelect
      options={AISLES}
      values={aisles}
      onValuesChange={setAisles}
      placeholder="Pick aisles"
      searchPlaceholder="Search aisles"
      ariaLabel="Aisles to count"
      className="w-full"
    />
  );
}

function PairRows() {
  const [rows, setRows] = useState<readonly FieldRow[]>(() => [
    createFieldRow('Color', 'Blue'),
    createFieldRow('Size', 'Medium'),
  ]);
  return (
    <KeyValueFieldArray
      label="Example product details"
      value={rows}
      onChange={setRows}
      keyLabel="Detail"
      valueLabel="Value"
      addLabel="Add detail"
      maxRows={5}
      className="w-full"
    />
  );
}

function SingleRows() {
  const [rows, setRows] = useState<readonly SingleFieldRow[]>(() => [
    createSingleValueRow('Front counter'),
  ]);
  return (
    <SingleValueFieldArray
      label="Example pickup points"
      value={rows}
      onChange={setRows}
      valueLabel="Pickup point"
      placeholder="Pickup point"
      addLabel="Add pickup point"
      maxRows={5}
      className="w-full"
    />
  );
}

function PhotoDrop() {
  const [files, setFiles] = useState<readonly DropzoneFileItem[]>([]);
  return (
    <Dropzone
      files={files}
      onFilesChange={setFiles}
      maxFiles={2}
      maxFileSize={1024 * 1024}
      accept={['image/png', 'image/jpeg']}
      emptyTitle="Add up to 2 product photos"
      footer={<p className="m-0 text-[12px] text-ink3">An example. Nothing is uploaded.</p>}
      className="w-full"
    />
  );
}

function StackedChoice() {
  const [speed, setSpeed] = useState('standard');
  return (
    <RadioGroupStacked
      name="interface-delivery"
      aria-label="Delivery speed"
      value={speed}
      onValueChange={setSpeed}
      className="w-full"
    >
      <RadioGroupStackedItem
        value="standard"
        label="Standard"
        description="Three to five days"
        trailing="$4"
      />
      <RadioGroupStackedItem
        value="next-day"
        label="Next day"
        description="Ordered before noon"
        trailing="$12"
      />
    </RadioGroupStacked>
  );
}

function CardChoice() {
  const [layout, setLayout] = useState('list');
  return (
    <RadioGroupCard
      name="interface-layout"
      aria-label="Catalog layout"
      value={layout}
      onValueChange={setLayout}
      className="w-full"
    >
      <RadioGroupCardItem
        value="list"
        label="List"
        preview={
          <span className="grid gap-1 p-2">
            <span className="h-1.5 rounded-full bg-surface-300" />
            <span className="h-1.5 rounded-full bg-surface-300" />
            <span className="h-1.5 rounded-full bg-surface-300" />
          </span>
        }
      />
      <RadioGroupCardItem
        value="grid"
        label="Grid"
        preview={
          <span className="grid grid-cols-2 gap-1 p-2">
            <span className="h-3 rounded-sm bg-surface-300" />
            <span className="h-3 rounded-sm bg-surface-300" />
            <span className="h-3 rounded-sm bg-surface-300" />
            <span className="h-3 rounded-sm bg-surface-300" />
          </span>
        }
      />
    </RadioGroupCard>
  );
}

function PickerStates() {
  const [state, setState] = useState<SelectionListStateKind>('empty');
  return (
    <div className="grid w-full gap-2">
      <ToggleGroup
        type="single"
        size="sm"
        value={state}
        onValueChange={(next) => setState(next as SelectionListStateKind)}
        aria-label="State of the example picker"
      >
        <ToggleGroupItem value="loading">Loading</ToggleGroupItem>
        <ToggleGroupItem value="error">Failed</ToggleGroupItem>
        <ToggleGroupItem value="empty">Empty</ToggleGroupItem>
      </ToggleGroup>
      <SelectionListState
        state={state}
        loadingRows={2}
        errorMessage="Could not load suppliers"
        onRetry={() => setState('loading')}
        emptyMessage="No suppliers yet"
        emptyAction={
          <Btn size="xs" variant="ghost">
            Add supplier
          </Btn>
        }
        className="rounded-md border border-edge"
      />
    </div>
  );
}

function PausedForm() {
  const [paused, setPaused] = useState(true);
  const [clicks, setClicks] = useState(0);
  return (
    <>
      <DisableInteraction disabled={paused} className="flex items-center gap-2">
        <Btn size="sm" variant="ghost" onClick={() => setClicks((current) => current + 1)}>
          Add one
        </Btn>
        <span className="text-[12px] tabular-nums text-ink3">Added: {clicks}</span>
      </DisableInteraction>
      <Btn size="sm" variant="quiet" onClick={() => setPaused((current) => !current)}>
        {paused ? 'Let clicks through' : 'Hold clicks'}
      </Btn>
    </>
  );
}

export const INPUT_PARTS: PartGroup = {
  title: 'Inputs',
  parts: [
    {
      name: 'Field, TextInput and TextArea',
      files: ['formControls'],
      rule: 'Every plain input sits in a Field, which gives it a label, a hint and an error that screen readers connect to it.',
      example: <Fields />,
    },
    {
      name: 'InputGroup',
      files: ['InputGroup'],
      rule: 'One input with something joined to either end: an icon, a unit or a small button. To copy or hide a value, use DataInput.',
      example: <SearchGroup />,
    },
    {
      name: 'DataInput',
      files: ['DataInput'],
      rule: 'A value people copy or keep hidden, such as an address or a key. For a value they type, use TextInput.',
      example: (
        <div className="grid w-full gap-2">
          <DataInput
            aria-label="Example shop address"
            prefix="https://"
            value="shop.example.com"
            readOnly
            copy
            mono
          />
          <DataInput
            aria-label="Example key"
            value="not-a-real-key"
            readOnly
            reveal
            copy
            mono
            autoComplete="off"
          />
        </div>
      ),
    },
    {
      name: 'ExpandingTextArea',
      files: ['ExpandingTextArea'],
      rule: 'Chat and notes: it grows as you write, up to a limit, and Enter can send. For a fixed box in a form, use TextArea.',
      example: <GrowingNote />,
    },
    {
      name: 'InputOTP',
      files: ['InputOTP'],
      rule: 'One-time codes only. A pasted code fills every box.',
      example: <PickupCode />,
    },
    {
      name: 'PasswordStrengthBar',
      files: ['PasswordStrengthBar'],
      rule: 'Guides someone who is choosing a password. It is advice only: the server still enforces the real rules.',
      example: <PasswordField />,
    },
    {
      name: 'MultiSelect',
      files: ['MultiSelect'],
      rule: 'Picks several values from a long list by searching. For two or three choices, use ToggleGroup.',
      example: <AislePicker />,
    },
    {
      name: 'RadioGroupStacked',
      files: ['FormCard'],
      rule: 'One choice from a few that each need a line of explanation.',
      example: <StackedChoice />,
    },
    {
      name: 'RadioGroupCard',
      files: ['FormCard'],
      rule: 'One choice from a few that are easier to see than to read, each with a small preview.',
      example: <CardChoice />,
    },
    {
      name: 'KeyValueFieldArray',
      files: ['KeyValueFieldArray'],
      rule: 'Rows of a name and a value that people add and remove. It points out a name used twice.',
      example: <PairRows />,
    },
    {
      name: 'SingleValueFieldArray',
      files: ['KeyValueFieldArray'],
      rule: 'Rows with one value each, such as a list of addresses.',
      example: <SingleRows />,
    },
    {
      name: 'Dropzone',
      files: ['Dropzone'],
      rule: 'Takes files by drop or by browsing, and checks type and size before anything is sent.',
      example: <PhotoDrop />,
    },
    {
      name: 'SelectionListState',
      files: ['SelectionListState'],
      rule: 'What a picker or a dropdown shows while it loads, after it fails and when it is empty. For a whole page, use an empty state.',
      example: <PickerStates />,
    },
    {
      name: 'DisableInteraction',
      files: ['DisableInteraction'],
      rule: 'Holds clicks and keys on a whole region while work runs, and leaves focus where it was. For one button, use its loading state.',
      example: <PausedForm />,
    },
  ],
};

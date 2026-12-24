import { useState } from 'react';
import {
  Btn,
  DataInput,
  DisableInteraction,
  ExpandingTextArea,
  Field,
  RadioGroupCard,
  RadioGroupCardItem,
  RadioGroupStacked,
  RadioGroupStackedItem,
  TextArea,
  TextInput,
} from '@linearbits/sdk/ui';
import type { PartGroup } from './InterfacePartsKit';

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
      name: 'DisableInteraction',
      files: ['DisableInteraction'],
      rule: 'Holds clicks and keys on a whole region while work runs, and leaves focus where it was. For one button, use its loading state.',
      example: <PausedForm />,
    },
  ],
};

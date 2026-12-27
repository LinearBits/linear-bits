/** Polls to start from: browse, use, and keep your own. Loaded when first opened. */
import { RowTemplates, type TemplatesMode } from '../../templates/RowTemplates';
import type { TemplateRowsShape } from '../../templates/RowsTemplateDialog';
import { readPollPayload, usePollLibrary, type PollPayload } from './pollLibrary';
import { MAX_OPTION, MAX_OPTIONS } from './pollsLogic';
import { POLL_CATEGORIES } from './pollTemplates';

const SHAPE: TemplateRowsShape = {
  rowNoun: 'Option',
  rowFields: [
    { key: 'label', label: 'Text', placeholder: 'Yes, with a concern', maxLength: MAX_OPTION },
  ],
  headFields: [
    {
      key: 'question',
      label: 'Question',
      placeholder: 'Can you live with this decision?',
      maxLength: 180,
    },
    { key: 'multi', label: 'People can pick more than one', type: 'toggle' },
    { key: 'anonymous', label: 'Hide who voted for what', type: 'toggle' },
    {
      key: 'candidate',
      label: 'About a candidate, so keep the result off a shared board',
      type: 'toggle',
    },
  ],
  minRows: 2,
  maxRows: MAX_OPTIONS,
  newRow: { label: '' },
};

export function PollTemplateDialog({
  mode,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly current?: PollPayload | undefined;
  readonly onUse: (payload: PollPayload) => void;
  readonly onClose: () => void;
}) {
  return (
    <RowTemplates
      mode={mode}
      noun="poll"
      namePlaceholder="Sprint goal check"
      title="Poll templates"
      description="It opens in the composer, so you can change it before anyone sees it."
      view={usePollLibrary()}
      categories={POLL_CATEGORIES}
      shape={SHAPE}
      current={current}
      createLabel="New poll"
      useLabel="Use poll"
      renderPreview={({ payload }) => (
        <span aria-hidden="true" className="flex flex-wrap gap-1">
          {readPollPayload(payload).options.map((option) => (
            <span
              key={option}
              className="rounded-full border border-edge px-2 py-0.5 text-[12px] text-ink3"
            >
              {option}
            </span>
          ))}
        </span>
      )}
      previewText={({ question, options }) =>
        [question, ...options.map((option) => `• ${option}`)].join('\n')
      }
      toRows={(payload) => {
        const { kind, question, options, multi, anonymous } = readPollPayload(payload);
        return {
          head: {
            question,
            multi: String(multi),
            anonymous: String(anonymous),
            candidate: String(kind === 'hire'),
          },
          rows: options.map((label) => ({ label })),
        };
      }}
      fromRows={({ head, rows }): PollPayload => {
        const question = head['question']?.trim() ?? '';
        if (!question) throw new Error('Write the question people will see.');
        return {
          kind: head['candidate'] === 'true' ? 'hire' : 'custom',
          question,
          options: rows.map((row) => (row['label'] ?? '').trim()),
          multi: head['multi'] === 'true',
          anonymous: head['anonymous'] === 'true',
        };
      }}
      onUse={(payload) => onUse(readPollPayload(payload))}
      onClose={onClose}
    />
  );
}

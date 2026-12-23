import { consoleChrome } from '@admin/shell/console';
import { Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { FLAG_BATCH_LIMIT, REASON_MAX } from './flagDrafts';
import { ConflictPanel, StagedChangesTable } from './FlagPanels';
import type { useFlagsModel } from './useFlagsModel';

export function FlagStagedPanel({
  model,
  onRequestPublish,
}: {
  model: ReturnType<typeof useFlagsModel>;
  onRequestPublish: () => void;
}) {
  if (model.conflicts && model.conflicts.length > 0) return <ConflictPanel model={model} />;
  return (
    <form
      aria-label="Publish staged feature flag changes"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onRequestPublish();
      }}
    >
      {model.staged.length === 0 ? (
        <p className={consoleChrome.empty}>
          Nothing staged — this editor matches the published flags.
        </p>
      ) : (
        <>
          <StagedChangesTable
            changes={model.staged}
            caption="Staged feature flag changes"
            newLabel="Staged"
            notes={model.revertNotes}
          />
          <p className={consoleChrome.metaLabel}>
            {model.staged.length} / {FLAG_BATCH_LIMIT} changes
          </p>
          {model.overBatchLimit ? (
            <p role="alert" className="text-xs text-bad">
              The server applies a batch in one transaction and caps it at {FLAG_BATCH_LIMIT}.
              Splitting it here would risk a half-published state, so publish fewer at a time.
            </p>
          ) : null}
          <Field
            label="Reason"
            hint={`${model.reason.trim().length}/${REASON_MAX} · stored on the override and in the audit log`}
            {...(model.reasonProblem ? { error: model.reasonProblem } : {})}
          >
            <textarea
              className={inputCls}
              name="reason"
              rows={3}
              required
              maxLength={REASON_MAX}
              value={model.reason}
              onChange={(event) => model.setReason(event.target.value)}
              placeholder="Why is this changing?"
            />
          </Field>
          <button
            tabIndex={!model.canPublish ? -1 : 0}
            type="submit"
            className="sr-only"
            disabled={!model.canPublish}
          >
            Review staged feature flag changes
          </button>
        </>
      )}
      {model.saveNote ? (
        <p role="alert" className="text-xs text-bad">
          {model.saveNote}
        </p>
      ) : null}
    </form>
  );
}

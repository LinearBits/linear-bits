import { useState } from 'react';
import { EyeIcon, EyeOffIcon, Loader2Icon } from 'lucide-react';
import { DialogShortcutHint } from '@linearbits/design/ui/DialogStudio';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, dangerCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { SCENE_PUBLISH_REASONS, SCENE_UNPUBLISH_REASONS } from '@admin/shell/forms/readyReasons';
import { Dialog } from '@admin/shell/overlays';
import { type AdminMemoryScene, type AdminMemorySceneProblem } from './memoryScenesApi';

export type StatusTarget = {
  problem: AdminMemorySceneProblem;
  scene: AdminMemoryScene;
  /** true = publish to learners, false = unpublish. */
  publish: boolean;
};

/**
 * Publish or unpublish one scene. The note is optional; it rides into the
 * audit log beside the action, which is where "why did this come down?" gets
 * answered later.
 */
export function SceneStatusDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: StatusTarget;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { problem, scene, publish } = target;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lastPublished = !publish && problem.activeCount <= 1;
  const description = publish
    ? `Learners will see ${scene.title} on ${problem.problemTitle} in the Scene Book on their next load.`
    : lastPublished
      ? `This is the only published scene for ${problem.problemTitle}. Unpublishing it removes that problem from the learner Scene Book until a scene is published again. The scene stays here and can be published again.`
      : `This hides ${scene.title} from every learner. It stays here with its artwork and history, and can be published again at any time.`;
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason);
      onClose();
    } catch (statusError) {
      setError(
        statusError instanceof Error
          ? statusError.message
          : publish
            ? 'Scene could not be published'
            : 'Scene could not be unpublished',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={busy ? () => undefined : onClose}
      title={publish ? `Publish ${scene.title}?` : `Unpublish ${scene.title}?`}
      description={description}
      onSubmitShortcut={busy ? undefined : () => void submit()}
      shortcutHint={<DialogShortcutHint label={publish ? 'to publish' : 'to unpublish'} />}
      footer={
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={publish ? primaryBtnCls : dangerCls}
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : publish ? (
              <EyeIcon className="h-3.5 w-3.5" />
            ) : (
              <EyeOffIcon className="h-3.5 w-3.5" />
            )}
            {publish ? 'Publish scene' : 'Unpublish scene'}
          </button>
        </>
      }
    >
      <Field label="Audit note (optional)">
        <textarea
          className={cn(inputCls, 'min-h-16 resize-y')}
          value={reason}
          disabled={busy}
          maxLength={500}
          placeholder={publish ? 'Why this scene is ready' : 'Why this scene is coming down'}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <ReasonPicks
        className="mt-1.5"
        label="Ready notes"
        reasons={publish ? SCENE_PUBLISH_REASONS : SCENE_UNPUBLISH_REASONS}
        value={reason}
        disabled={busy}
        onPick={setReason}
      />
      {error ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

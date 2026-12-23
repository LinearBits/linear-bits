import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { SendIcon, UserRoundIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { MAX_ORBIT_COMMENT_CHARS, orbitCommentLength } from '@/lib/orbit/reactions';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import { orbitCopy } from './orbitCopy';

/** The counter stays out of the way until the cap is close. */
const COUNTER_FROM = MAX_ORBIT_COMMENT_CHARS - 60;
/** The box grows with the draft up to about six lines, then scrolls. */
const MAX_BOX_PX = 132;

/**
 * One short remark, for a signed-in learner (a guest gets the panel's sign-in
 * call to action instead, never a disabled form). The vote is not chosen here:
 * a comment rides on the chip the learner already picked, and the server
 * stamps it.
 */
export function OrbitComposer({
  avatarSeed,
  busy = false,
  onPost,
}: {
  readonly avatarSeed: string;
  readonly busy?: boolean;
  readonly onPost: (body: string) => Promise<boolean>;
}) {
  const [body, setBody] = useState('');
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const used = orbitCommentLength(body);
  const over = used > MAX_ORBIT_COMMENT_CHARS;
  const empty = body.trim() === '';

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, MAX_BOX_PX)}px`;
  }, [body]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (empty || over || busy) return;
    if (await onPost(body.trim())) setBody('');
  };

  return (
    <form className="orb-compose" onSubmit={(event) => void submit(event)}>
      <span className="orb-compose__avatar" aria-hidden>
        {avatarSeed ? (
          <ProfileCharacterAvatar seed={avatarSeed} size={28} decorative />
        ) : (
          <UserRoundIcon />
        )}
      </span>
      <div className={cn('orb-compose__box', over && 'orb-compose__box--over')}>
        <textarea
          ref={boxRef}
          className="orb-compose__input"
          rows={1}
          value={body}
          aria-label={orbitCopy.composerLabel}
          aria-invalid={over || undefined}
          placeholder={orbitCopy.composerPlaceholder}
          // Read-only, not disabled, while sending: `disabled` would drop the
          // keyboard focus to <body> on every ⌘Enter post.
          readOnly={busy}
          aria-busy={busy || undefined}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="orb-compose__bar">
          <span className="orb-compose__hint" aria-hidden>
            {orbitCopy.composerHint}
          </span>
          <span
            className={cn('orb-compose__count', over && 'orb-compose__count--over')}
            aria-live="polite"
          >
            {over
              ? orbitCopy.overLimit
              : used >= COUNTER_FROM
                ? orbitCopy.left(MAX_ORBIT_COMMENT_CHARS - used)
                : ''}
          </span>
          <button
            tabIndex={0}
            type="submit"
            className="orb-compose__send"
            // `submit` ignores the press; focus stays on Post as it turns off.
            aria-disabled={empty || over || busy || undefined}
          >
            <SendIcon aria-hidden />
            {busy ? orbitCopy.posting : orbitCopy.post}
          </button>
        </div>
      </div>
    </form>
  );
}

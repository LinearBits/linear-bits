import { LocalSaveNotice } from '@/shell/auth/LocalSaveNotice';
import { useIsAnonymousHost } from '@/hooks/anonymousHost';
import { readGuestTokenFromUrl, readShareFromUrl } from '@/store/navigation/shareState';
import { inviteTokenForLink, useGuestInviteToken } from '@/store/session/guestInviteToken';
import { useBoardShareView } from './boardShareView';

/**
 * The "saved on this device" toast for an anonymous host of the collaboration
 * board. Hidden for an invited candidate (their room is the host's, not theirs,
 * and the latched invite token says so before the room is joined), in stage
 * mode and while presenting or screen sharing: nothing of the host's own chrome
 * belongs on a candidate-clean or shared screen.
 */
export function InterviewLocalSaveNotice({
  candidateView,
  stageMode,
}: {
  candidateView: boolean;
  stageMode: boolean;
}) {
  const anonymous = useIsAnonymousHost();
  // Read the address bar as well as the latch: on a cold load of an invite link
  // this renders in the same pass as the guest gate, before anything is latched.
  const urlToken = readGuestTokenFromUrl();
  useGuestInviteToken(urlToken);
  const invited = (urlToken ?? inviteTokenForLink(readShareFromUrl())) !== null;
  const { screenSafe, audiencePreview } = useBoardShareView();
  if (!anonymous || invited || candidateView || stageMode || screenSafe || audiencePreview)
    return null;
  return (
    <LocalSaveNotice
      feature="the collaboration board"
      floating
      mobileCompact
      className="interview-local-save-notice"
      floatingClassName="bottom-[calc(1rem+var(--board-footer-reserve,4.5rem)+var(--idea-bottom-inset,0px)+3.25rem)]"
    />
  );
}

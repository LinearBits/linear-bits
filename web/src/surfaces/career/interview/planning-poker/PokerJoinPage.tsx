import { ArrowUpRightIcon, SpadeIcon } from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { InterviewToolsSurface } from '../board/InterviewToolsSurface';
import { readPokerJoinCode } from './share';
import './planning-poker.css';

// Invitees land here outside the Workspace, which is what loads `theme.css`:
// without it the tools' `--panel` surfaces (the session drawer, cards) paint
// transparent over the page.
void ensureThemeShellCssLoaded();

export function PokerJoinPage() {
  useAppHeader({ title: 'Planning Poker' });
  const canvasLink = (
    <a className="interview-poker-join-page__canvas" href={pagePath('interview')}>
      Open canvas <ArrowUpRightIcon size={15} aria-hidden="true" />
    </a>
  );
  return (
    <div className="interview-poker-join-page">
      <header className="interview-poker-join-page__header">
        <h1>
          <SpadeIcon size={17} aria-hidden="true" /> Planning Poker
        </h1>
        {canvasLink}
      </header>
      <div className="interview-poker-join-page__body">
        <InterviewToolsSurface active initialPokerCode={readPokerJoinCode()} />
      </div>
    </div>
  );
}

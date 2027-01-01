import { Fragment, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { ChevronRightIcon, Loader2Icon, LogOutIcon, Settings2Icon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { focusRing } from '@linearbits/design/ui/typography';
import { openOverlay } from '@/lib/navigation/overlayRoute';
import { cn } from '@/lib/utils/cn';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { IconChip } from '@/components/shared/profileUi';
import type { PROFILE_SECTIONS, ProfileSectionId, ProfileView } from './profileSectionsConfig';

const SIGN_OUT_COPY = {
  failed: 'Could not sign out — check your connection and try again.',
  anywayHint: 'Unsynced changes will be sent the next time you sign in.',
  anyway: 'Sign out anyway',
} as const;

export function ProfileSectionNav({
  sections,
  activeSectionId,
  profileView,
  isMobile,
  profileTablistRef,
  signingOut,
  signOutError,
  onSelectSection,
  onKeyDown,
  onSignOut,
}: {
  sections: readonly (typeof PROFILE_SECTIONS)[number][];
  activeSectionId: ProfileSectionId;
  profileView: ProfileView;
  isMobile: boolean;
  profileTablistRef: RefObject<HTMLDivElement | null>;
  signingOut: boolean;
  signOutError: 'sync' | 'other' | null;
  onSelectSection: (id: ProfileSectionId) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => void;
  onSignOut: (force?: boolean) => void;
}) {
  return (
    <nav
      aria-label="Profile sections"
      className="pf-nav min-w-0 p-1.5 @min-[768px]/profile-frame:sticky @min-[768px]/profile-frame:top-4 @min-[768px]/profile-frame:overflow-y-auto"
    >
      <div
        ref={profileTablistRef}
        role="tablist"
        aria-label="Profile sections"
        aria-orientation={isMobile ? 'horizontal' : 'vertical'}
        {...(isMobile ? { 'aria-describedby': 'profile-tab-scroll-hint' } : {})}
        {...tourAnchor(TOUR_ANCHORS.profileSections)}
        className="flex gap-1 overflow-x-auto pb-1 @min-[768px]/profile-frame:flex-col @min-[768px]/profile-frame:gap-0.5 @min-[768px]/profile-frame:overflow-visible @min-[768px]/profile-frame:pb-0"
      >
        {sections.map((section, index) => {
          const active = section.id === activeSectionId;
          return (
            <Fragment key={section.id}>
              {section.group !== sections[index - 1]?.group && (
                <span
                  aria-hidden="true"
                  className="hidden heading-meta px-2.5 pb-0.5 pt-2.5 text-foreground-lighter first:pt-1 @min-[768px]/profile-frame:block"
                >
                  {section.group}
                </span>
              )}
              <button
                id={`profile-tab-${section.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`profile-panel-${section.id}`}
                tabIndex={active ? 0 : -1}
                data-profile-section={section.id}
                data-profile-view-active={profileView === section.id}
                data-hue={section.hue}
                onClick={() => onSelectSection(section.id)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  'pf-nav-item group relative flex shrink-0 items-center gap-2 px-2.5 py-1.5 text-left touch-manipulation',
                  focusRing,
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="hidden @min-[768px]/profile-frame:block absolute inset-y-1.5 start-0 w-0.5 rounded-full bg-accent"
                  />
                ) : null}
                <IconChip icon={section.icon} size="sm" solid={active} />
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-nowrap text-[length:var(--fs-sm)] font-semibold leading-tight @min-[768px]/profile-frame:whitespace-normal">
                    {section.label}
                  </span>
                </span>
                <ChevronRightIcon
                  className={cn(
                    'hidden h-3.5 w-3.5 shrink-0 transition @min-[768px]/profile-frame:block',
                    active
                      ? 'translate-x-0 text-[var(--ph-ink)]'
                      : '-translate-x-0.5 opacity-0 group-hover:opacity-60',
                  )}
                  aria-hidden
                />
              </button>
            </Fragment>
          );
        })}
      </div>

      <p
        id="profile-tab-scroll-hint"
        className="flex items-center gap-1 px-2 pb-0.5 pt-1 text-[length:var(--fs-2xs)] font-medium text-ink3 @min-[768px]/profile-frame:hidden"
      >
        <ChevronRightIcon className="h-3 w-3 text-ink3" aria-hidden />
        Swipe to explore all sections
      </p>

      <div className="mt-1.5 border-t border-border-default pt-1.5 @min-[768px]/profile-frame:mt-2 @min-[768px]/profile-frame:pt-2">
        <button
          tabIndex={0}
          type="button"
          onClick={() => openOverlay('settings', 'workspace')}
          className={cn(
            'pf-nav-item flex w-full items-center gap-1.5 px-1.5 py-1.5 text-start text-[length:var(--fs-sm)] font-semibold text-ink2 touch-manipulation',
            focusRing,
          )}
        >
          <span className="grid size-6 shrink-0 place-items-center" aria-hidden="true">
            <Settings2Icon className="size-3.5" />
          </span>
          <span className="min-w-0 leading-tight">Workspace preferences</span>
        </button>
        <button
          type="button"
          onClick={() => onSignOut()}
          disabled={signingOut}
          tabIndex={signingOut ? -1 : 0}
          {...tourAnchor(TOUR_ANCHORS.profileSignOut)}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-[var(--pf-radius-ctl)] border border-transparent px-2 py-1.5 text-[length:var(--fs-sm)] font-semibold text-bad transition-colors duration-150 hover:border-bad/25 hover:bg-badbg active:scale-[0.985] touch-manipulation disabled:opacity-50',
            focusRing,
          )}
        >
          <span className="grid size-7 place-items-center rounded-md bg-badbg">
            {signingOut ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOutIcon className="h-3.5 w-3.5" />
            )}
          </span>
          Sign out
        </button>
        {signOutError ? (
          <Admonition
            type="destructive"
            layout="vertical"
            role="alert"
            className="mt-2"
            description={
              <>
                {SIGN_OUT_COPY.failed}
                {signOutError === 'sync' ? (
                  <>
                    {' '}
                    {SIGN_OUT_COPY.anywayHint}{' '}
                    <button
                      tabIndex={signingOut ? -1 : 0}
                      type="button"
                      className={cn('font-semibold underline', focusRing)}
                      disabled={signingOut}
                      onClick={() => onSignOut(true)}
                    >
                      {SIGN_OUT_COPY.anyway}
                    </button>
                  </>
                ) : null}
              </>
            }
          />
        ) : null}
      </div>
    </nav>
  );
}

import { useMemo } from 'react';
import { FeedbackLauncher } from '@linearbits/shared/feedback/FeedbackLauncher';
import { useAuthOptional } from '@/platform/session/authContext';
import { isFeedbackOperator } from './isFeedbackOperator';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import './feedback-host.css';

const APP_VERSION = String(import.meta.env.VITE_BUILD_ID ?? '').trim();

/** Practice (`/learn/plans`) is dense enough that a labelled pill overlaps the
 * board, so the trigger goes icon-only there. */
const COMPACT_TRIGGER_ROUTES = new Set(['plans']);

/**
 * Pad's feedback entry point. Immersive routes hide the floating trigger;
 * the header Help menu still opens this same dialog. Snapshots attach
 * reproduce-friendly context when the dialog opens.
 *
 * A signed-in operator gets the "Report a task" form instead of the reporter
 * one — see {@link isFeedbackOperator}, which the account menu's entry point
 * shares so the label and the form it opens cannot disagree.
 */
export function FeedbackHost() {
  const { route, mode, activeItemId, problemFocused, hubPage } = useWorkspaceNavigation();
  const { theme, themePreset } = useWorkspaceAppearance();
  const [language] = useProgrammingLanguage();
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  const email = profile?.email?.trim();
  const displayName = profile?.display_name?.trim();
  const operator = isFeedbackOperator(profile);
  // ERP and Jobs keep a page's main controls (a till's Take payment, AI Apply's
  // Pause) in that corner. Jobs opens this dialog from its own header menu.
  const triggerHidden =
    route === 'erp' ||
    route === 'jobs' ||
    route === 'learn-memory' ||
    route === 'dojo' ||
    (route === 'workspace' && problemFocused);
  const triggerCompact = COMPACT_TRIGGER_ROUTES.has(route);

  const extraContext = useMemo(() => {
    const extra: Record<string, unknown> = {
      language,
      theme,
      themePreset,
      mode,
    };
    if (problemFocused && activeItemId) extra.itemId = activeItemId;
    else if (hubPage) extra.hubPage = hubPage;
    return extra;
  }, [language, theme, themePreset, mode, problemFocused, activeItemId, hubPage]);

  return (
    <div className="learn-feedback-host" data-route={route} data-operator={operator || undefined}>
      <FeedbackLauncher
        app="pad"
        route={route}
        placement="bottom-right"
        triggerHidden={triggerHidden}
        compact={triggerCompact}
        extraContext={extraContext}
        operator={operator}
        {...(operator ? { inboxUrl: (id: string) => `/admin/feedback?open=${id}` } : {})}
        {...(APP_VERSION ? { appVersion: APP_VERSION } : {})}
        {...(email ? { accountEmail: email } : {})}
        {...(email && displayName ? { accountName: displayName } : {})}
      />
    </div>
  );
}

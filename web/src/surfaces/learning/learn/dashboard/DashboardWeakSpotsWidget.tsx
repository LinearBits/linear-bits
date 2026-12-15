import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { Meter } from '@linearbits/design/components';
import { pagePath } from '@/lib/navigation/appRoute';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { LearnWidget } from './widgets/LearnWidget';
import { percentage } from './progressSignals';
import type { FocusArea } from './learningInsights';

const MAX_FOCUS_AREAS = 3;

function BlindspotTestLink({ style, children }: { style: CSSProperties; children: ReactNode }) {
  const nav = useOptionalWorkspaceNavigation();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!nav || event.button !== 0 || modified) return;
    event.preventDefault();
    nav.enterBlindspotTest();
  };
  return (
    <a href={pagePath('blindspot-test')} style={style} onClick={onClick}>
      {children}
    </a>
  );
}

/**
 * Where accuracy is thinnest, capped so a heavy quiz user does not get an
 * unbounded list. The strongest area is an anchor, not part of the weak list,
 * so it renders whenever it exists — including for a learner who has a
 * strongest area but nothing weak enough to name.
 */
export function DashboardWeakSpotsWidget({
  focusAreas,
  strongest,
}: {
  focusAreas: readonly FocusArea[];
  strongest: FocusArea | null;
}) {
  const shown = focusAreas.slice(0, MAX_FOCUS_AREAS);
  const weakest = shown[0];

  if (shown.length === 0 && !strongest) {
    return (
      <LearnWidget
        id="weak"
        title="Weak spots"
        teach="Attempt a few quizzes to expose weak patterns."
      >
        <div style={{ marginTop: '12px' }}>
          <BlindspotTestLink
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--brand-primary, #6366f1)',
              textDecoration: 'none',
              gap: '4px',
            }}
          >
            Take 2-min Blindspot Diagnostic →
          </BlindspotTestLink>
        </div>
      </LearnWidget>
    );
  }

  return (
    <LearnWidget
      id="weak"
      title="Weak spots"
      {...(weakest ? { stat: percentage(weakest.accuracy) } : {})}
    >
      <ul className="lw-rows">
        {shown.map((area) => (
          <li key={area.id} className="lw-row">
            <span>{area.title}</span>
            <Meter
              value={area.accuracy == null ? 0 : area.accuracy * 100}
              max={100}
              tone="warn"
              height={7}
              label={`${area.title} accuracy`}
            />
            <strong>{percentage(area.accuracy)}</strong>
          </li>
        ))}
        {strongest ? (
          <li className="lw-row" data-tone="good">
            <span>{strongest.title}</span>
            <em>Strongest area</em>
            <strong>{percentage(strongest.accuracy)}</strong>
          </li>
        ) : null}
      </ul>
      <div
        style={{
          marginTop: '10px',
          paddingTop: '8px',
          borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
        }}
      >
        <BlindspotTestLink
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--brand-primary, #6366f1)',
            textDecoration: 'none',
          }}
        >
          Check Algorithmic Blindspots →
        </BlindspotTestLink>
      </div>
    </LearnWidget>
  );
}

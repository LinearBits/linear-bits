import type { CSSProperties } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { CtaLink } from './landingLinks';
import { FEATURE_GROUPS, visibleByFlag, type HomeFlags } from './homeContent';

export function FeatureAtlas({ flags }: { flags: HomeFlags }) {
  const groups = FEATURE_GROUPS.map((group) => ({
    ...group,
    tiles: visibleByFlag(group.tiles, flags).map((tile) => ({
      ...tile,
      label: tile.badge ? `${tile.title} · ${tile.badge}` : tile.title,
    })),
  })).filter((group) => group.tiles.length > 0);

  if (groups.length === 0) return null;

  const coreGroups = groups
    .filter((group) => group.tier !== 'secondary')
    .sort((a, b) => (a.memory === b.memory ? 0 : a.memory ? -1 : 1));
  const supportingGroups = groups.filter((group) => group.tier === 'secondary');

  return (
    <section className="lp-band lp-atlas" id="features" aria-labelledby="lp-atlas-title">
      <div className="lp-wrap">
        <header className="lp-sechead">
          <p className="lp-kick">LinearBits Learn</p>
          <h2 id="lp-atlas-title">Tools for coding interviews</h2>
          <p className="lp-sechead__lede">
            Choose a topic to study, review a problem you solved earlier or practice with a partner.
          </p>
        </header>

        <div className="lp-atlas__grid">
          {coreGroups.map((group, groupIndex) => (
            <section
              key={group.id}
              className="lp-atlas__col"
              data-group={group.id}
              data-memory={group.memory ? '' : undefined}
              aria-labelledby={`lp-atlas-${group.id}`}
              style={{ '--lp-delay': `${groupIndex * 80}ms` } as CSSProperties}
            >
              <header className="lp-atlas__colhead">
                <span className="lp-atlas__step">{String(groupIndex + 1).padStart(2, '0')}</span>
                <h3 id={`lp-atlas-${group.id}`}>
                  {group.memory ? <Sparkles className="h-3.5 w-3.5" aria-hidden /> : null}
                  {group.title}
                </h3>
                <p>{group.blurb}</p>
              </header>
              <ul className="lp-atlas__tiles">
                {group.tiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <li key={tile.id}>
                      <CtaLink href={tile.href} className="lp-tile" ariaLabel={tile.label}>
                        <span className="lp-tile__icon" aria-hidden>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="lp-tile__copy">
                          <b>{tile.label}</b>
                          <small>{tile.line}</small>
                        </span>
                        <ArrowUpRight className="lp-tile__go h-3.5 w-3.5" aria-hidden />
                      </CtaLink>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {supportingGroups.length > 0 && (
          <div className="lp-atlas-supporting" data-tier="secondary">
            <div className="lp-atlas-supporting__head">
              <span className="lp-atlas-supporting__badge">Linear Jobs</span>
              <p className="lp-atlas-supporting__note">
                Use the same account to find roles and manage your applications.
              </p>
            </div>
            {supportingGroups.map((group) => (
              <section
                key={group.id}
                className="lp-atlas__col lp-atlas__col--supporting"
                data-group={group.id}
                aria-labelledby={`lp-atlas-${group.id}`}
              >
                <header className="lp-atlas__colhead">
                  <h3 id={`lp-atlas-${group.id}`}>{group.title}</h3>
                  <p>{group.blurb}</p>
                </header>
                <ul className="lp-atlas__tiles lp-atlas__tiles--row">
                  {group.tiles.map((tile) => {
                    const Icon = tile.icon;
                    return (
                      <li key={tile.id}>
                        <CtaLink href={tile.href} className="lp-tile" ariaLabel={tile.label}>
                          <span className="lp-tile__icon" aria-hidden>
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="lp-tile__copy">
                            <b>{tile.label}</b>
                            <small>{tile.line}</small>
                          </span>
                          <ArrowUpRight className="lp-tile__go h-3.5 w-3.5" aria-hidden />
                        </CtaLink>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

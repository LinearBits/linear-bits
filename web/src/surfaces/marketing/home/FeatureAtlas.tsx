import { ArrowUpRight } from 'lucide-react';
import { LandingLink, LandingSectionHeader } from '@/shell/landing/LandingPrimitives';
import { FEATURE_GROUPS, visibleByFlag, type HomeFlags } from './homeContent';

export function FeatureAtlas({ flags }: { readonly flags: HomeFlags }) {
  const groups = FEATURE_GROUPS.filter((group) => group.tier !== 'secondary')
    .map((group) => ({
      ...group,
      tiles: visibleByFlag(group.tiles, flags).map((tile) => ({
        ...tile,
        label: tile.badge ? `${tile.title} · ${tile.badge}` : tile.title,
      })),
    }))
    .filter((group) => group.tiles.length > 0);

  if (groups.length === 0) return null;

  return (
    <section className="lb-band" id="features" aria-labelledby="lp-atlas-title">
      <div className="lb-landing__container">
        <LandingSectionHeader
          titleId="lp-atlas-title"
          eyebrow="Complete toolkit"
          title="Every tool in LinearBits Learn"
          subtitle="Move cleanly between courses, visual memory rooms, animations, labs, code practice, and spaced review."
        />

        <div className="grid gap-4 lg:grid-cols-3">
          {groups.map((group) => (
            <section
              key={group.id}
              aria-labelledby={`lp-atlas-${group.id}`}
              className="lb-card flex flex-col gap-3 p-4"
            >
              <header className="border-b border-border-muted pb-2.5">
                <h3 id={`lp-atlas-${group.id}`} className="text-sm font-bold text-foreground">
                  {group.title}
                </h3>
                <p className="mt-0.5 text-xs text-foreground-light">{group.blurb}</p>
              </header>
              <ul className="space-y-1.5">
                {group.tiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <li key={tile.id}>
                      <LandingLink
                        href={tile.href}
                        aria-label={tile.label}
                        className="group flex items-center gap-2.5 rounded-lg border border-transparent p-2 transition-colors hover:border-border-default hover:bg-surface-75"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border-default bg-surface-75 text-accent">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-foreground group-hover:text-accent">
                            {tile.label}
                          </span>
                          <span className="block text-[11px] text-foreground-light">
                            {tile.line}
                          </span>
                        </span>
                        <ArrowUpRight
                          className="size-3.5 shrink-0 text-foreground-lighter group-hover:text-accent"
                          aria-hidden="true"
                        />
                      </LandingLink>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * The Tools section browser — live tools plus intentional roadmap stubs.
 */
import { ArrowRightIcon, LockIcon, UsersIcon, WrenchIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { PageGrid, PageSection, PageStack } from '@linearbits/sdk/ui';
import { useArcadeStrings } from '../locale';
import type { ArcadeStrings } from '../locale/messages';
import { ToolsSceneArt } from '../landing/landingArt';
import { cn } from '../../lib/utils/cn';
import { planningPokerHref } from '../../lib/navigation/gamesRoute';
import {
  LINKED_TOOLS,
  ROADMAP_TOOLS,
  TOOLS,
  type LinkedToolDef,
  type ToolId,
} from './toolsCatalog';

const TOOL_CARD_MIN = '28rem';

const TOOL_COPY: Record<
  ToolId | LinkedToolDef['id'],
  (t: ArcadeStrings) => { name: string; tagline: string; desc: string; cta: string }
> = {
  'planning-poker': (t) => ({
    name: t.tools.pokerName,
    tagline: t.tools.pokerTagline,
    desc: t.tools.pokerDesc,
    cta: t.tools.open,
  }),
  'shared-timer': (t) => ({
    name: t.tools.timerName,
    tagline: t.tools.timerTagline,
    desc: t.tools.timerDesc,
    cta: t.tools.start,
  }),
};

const LINKED_HREF: Record<LinkedToolDef['id'], () => string> = {
  'planning-poker': planningPokerHref,
};

export function ToolsGallery({ onOpen }: { onOpen: (tool: ToolId) => void }) {
  const t = useArcadeStrings();
  const cards = [
    ...LINKED_TOOLS.map((tool) => ({ ...tool, href: LINKED_HREF[tool.id]() })),
    ...TOOLS.map((tool) => ({ ...tool, href: null })),
  ];

  return (
    <PageStack className="tools-gallery mx-auto w-full max-w-5xl px-[var(--hpad,1rem)] py-[var(--erp-section-gap,0.75rem)]">
      <PageSection
        id="tools"
        title={t.tools.title}
        description={t.tools.subtitle}
        icon={WrenchIcon}
        count={cards.length}
        collapsible={false}
        landmark
        padded
      >
        <PageGrid as="ul" min={TOOL_CARD_MIN} fit label={t.tools.title}>
          {cards.map((tool) => {
            const copy = TOOL_COPY[tool.id](t);
            const Card = tool.href ? 'a' : 'button';
            return (
              <li key={tool.id} className="flex">
                <Card
                  {...(tool.href
                    ? { href: tool.href }
                    : { type: 'button' as const, onClick: () => onOpen(tool.id as ToolId) })}
                  className={cn(
                    focusRing,
                    'group relative flex w-full touch-manipulation flex-col overflow-hidden rounded-[1.75rem] border border-edge bg-panel/75 text-start shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl transition-all hover:-translate-y-1 hover:shadow-[0_28px_80px_rgba(8,145,178,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:flex-row',
                  )}
                >
                  <div className="relative h-40 w-full shrink-0 overflow-hidden sm:h-auto sm:w-52">
                    <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                      <ToolsSceneArt className="h-full w-full" />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-[var(--erp-panel-pad,1.25rem)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-black tracking-tight text-ink">
                        {copy.name}
                      </span>
                      <span
                        className="erp-num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:var(--fs-2xs)] font-black text-white"
                        style={{ backgroundColor: tool.accent }}
                      >
                        <UsersIcon aria-hidden="true" className="h-3 w-3" />
                        {tool.minTeam}+
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[var(--eg-brand-ink)]">{copy.tagline}</p>
                    <p className="text-sm font-medium leading-6 text-ink2">{copy.desc}</p>
                    <span
                      className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-black transition-all group-hover:gap-2.5 motion-reduce:transition-none"
                      style={{ color: tool.accent }}
                    >
                      {copy.cta}
                      <ArrowRightIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
                    </span>
                  </div>
                </Card>
              </li>
            );
          })}
        </PageGrid>
      </PageSection>

      {ROADMAP_TOOLS.length > 0 ? (
        <PageSection
          id="planned-tools"
          title={t.tools.planned}
          description={t.tools.comingSoon}
          icon={LockIcon}
          count={ROADMAP_TOOLS.length}
          padded
        >
          <PageGrid as="ul" min={TOOL_CARD_MIN} fit label={t.tools.planned}>
            {ROADMAP_TOOLS.map((tool) => (
              <li key={tool.id} className="flex">
                <div
                  aria-disabled
                  className="relative flex w-full flex-col overflow-hidden rounded-[1.75rem] border border-dashed border-edge2 bg-panel/40 text-start opacity-80 sm:flex-row"
                >
                  <div
                    className="relative flex h-28 w-full shrink-0 items-center justify-center sm:h-auto sm:w-40"
                    style={{
                      background: `linear-gradient(135deg, color-mix(in srgb, ${tool.accent} 28%, transparent), transparent)`,
                    }}
                  >
                    <LockIcon className="h-6 w-6 text-ink3" aria-hidden />
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-[var(--erp-panel-pad,1.25rem)]">
                    <span className="text-lg font-black tracking-tight text-ink2">
                      {t.tools[tool.nameKey]}
                    </span>
                    <p className="text-sm font-bold text-ink3">{t.tools[tool.taglineKey]}</p>
                  </div>
                </div>
              </li>
            ))}
          </PageGrid>
        </PageSection>
      ) : null}
    </PageStack>
  );
}

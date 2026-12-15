import { ArrowRight } from 'lucide-react';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

export function CallToAction() {
  const { signedIn, appUrl } = useSession();
  const learnHref = appUrl('/learn');
  const coursesHref = appUrl('/learn/map');

  return (
    <section className="relative py-12">
      <div className="shell">
        <Reveal>
          <GlassCard
            hover={false}
            className="blueprint overflow-hidden rounded-panel px-6 py-14 text-center sm:px-12"
          >
            <h2 className="mx-auto max-w-2xl text-balance text-3xl font-bold leading-tight sm:text-4xl">
              Start with one coding problem
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-base text-ink2">
              Choose an Easy problem, walk through its Memory Room, then try writing the solution
              without looking at your notes.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a href={learnHref} {...newTabProps(learnHref)} className="btn btn-primary">
                {signedIn ? 'Open My Learning' : 'Start practicing for free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href={coursesHref} {...newTabProps(coursesHref)} className="btn btn-ghost">
                Browse courses
              </a>
            </div>
          </GlassCard>
        </Reveal>
      </div>
    </section>
  );
}

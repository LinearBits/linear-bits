import { ArrowRight, Sparkles } from 'lucide-react';
import { HeroTrackPreview } from '@/surfaces/marketing/company-site/components/HeroTrackPreview';
import { GradientBlob } from '@/surfaces/marketing/company-site/components/GradientBlob';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';
import { useCompanyOverview } from '@/surfaces/marketing/company-site/shell/CompanyOverviewProvider';

export function Hero() {
  const { signedIn, appUrl } = useSession();
  const { name } = useCompanyOverview();
  const ctaHref = appUrl('/learn');
  const erpHref = appUrl('/erp');

  return (
    <section id="top" className="blueprint relative overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-20">
      <GradientBlob
        id="hero-a"
        className="left-[-12%] top-[-8%] h-[34rem] w-[34rem]"
        from="var(--accent)"
        to="var(--primary)"
      />
      <GradientBlob
        id="hero-b"
        className="right-[-14%] top-[30%] h-[32rem] w-[32rem]"
        from="var(--gold)"
        to="var(--primary)"
        float="slower"
      />

      <div className="shell grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="text-center lg:text-left">
          <Reveal>
            <span className="chip">
              <Sparkles className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
              Technical interview prep
            </span>
          </Reveal>

          <Reveal index={1}>
            <h1 className="mt-6 text-balance text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
              Solve coding problems.{' '}
              <span className="text-gradient underline-dash">Explain your approach</span>.
            </h1>
          </Reveal>

          <Reveal index={2}>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-ink2 lg:mx-0">
              Practice algorithms and system design in{' '}
              <span className="whitespace-nowrap">{name} Learn</span>. Use{' '}
              <span className="whitespace-nowrap">Linear Jobs</span> to find openings, tailor your
              résumé, and track each interview.
            </p>
          </Reveal>

          <Reveal index={3}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <a href={ctaHref} {...newTabProps(ctaHref)} className="btn btn-primary">
                {signedIn ? 'Open My Learning' : 'Start practicing for free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="#products" className="btn btn-ghost">
                Explore tools
              </a>
              <a
                href={erpHref}
                {...newTabProps(erpHref)}
                className="px-2 py-2 text-sm font-medium text-ink2 underline-offset-4 transition-colors hover:text-ink hover:underline"
              >
                Linear ERP →
              </a>
            </div>
          </Reveal>
        </div>

        <Reveal index={4}>
          <HeroTrackPreview />
        </Reveal>
      </div>
    </section>
  );
}

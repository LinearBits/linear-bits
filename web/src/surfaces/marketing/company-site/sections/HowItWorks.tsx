import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { SectionHeading } from '@/surfaces/marketing/company-site/components/SectionHeading';
import { STEPS } from '@/surfaces/marketing/company-site/data/company';

export function HowItWorks() {
  return (
    <section id="how" className="relative py-24">
      <SectionHeading
        eyebrow="How it works"
        title={<>From first click to fully running</>}
        subtitle="Three calm steps. No clutter, no lock-in — just momentum you can see."
      />

      <div className="shell relative mt-16">
        {/* marching dashed road behind the milestones (desktop) */}
        <svg
          className="pointer-events-none absolute inset-x-0 top-7 mx-auto hidden h-2 w-2/3 md:block"
          viewBox="0 0 1000 8"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M6 4 H994"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            className="road-dash"
            opacity="0.6"
          />
        </svg>

        <ol className="grid gap-10 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <Reveal
              as="li"
              key={step.id}
              index={i}
              className="relative flex flex-col items-center text-center"
            >
              <div className="relative grid h-14 w-14 place-items-center rounded-full border border-accent/50 bg-bg shadow-co-glow">
                <span
                  className="road-pulse absolute inset-0 rounded-full border border-accent/50"
                  aria-hidden="true"
                />
                <span className="font-brand text-lg font-bold text-accent">{i + 1}</span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink2">{step.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

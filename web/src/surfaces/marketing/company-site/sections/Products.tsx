import { SectionHeading } from '@/surfaces/marketing/company-site/components/SectionHeading';
import { TrackShowcase } from '@/surfaces/marketing/company-site/components/TrackShowcase';
import { ErpOtherProductBand } from '@/surfaces/marketing/company-site/components/ErpOtherProductBand';

/**
 * Core Tech Prep track showcase (`#products`) followed by a quiet, separated
 * Other Product band for Linear ERP (`#erp-product`).
 */
export function Products() {
  return (
    <>
      <section id="products" className="relative py-20">
        <div className="shell">
          <SectionHeading
            eyebrow="Tech Prep"
            title="Tools for interview prep and job search"
            subtitle="Choose a topic in LinearBits Learn or start with a job opening in Linear Jobs."
          />

          <TrackShowcase />
        </div>
      </section>

      <ErpOtherProductBand />
    </>
  );
}

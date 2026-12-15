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
            eyebrow="Tech Prep Tracks"
            title="Everything between study and a signed offer"
            subtitle="Explore Full-Stack engineering, Data Structures & Memory Rooms, System Design, Company Loops, and Career Tracking without clutter."
          />

          <TrackShowcase />
        </div>
      </section>

      <ErpOtherProductBand />
    </>
  );
}

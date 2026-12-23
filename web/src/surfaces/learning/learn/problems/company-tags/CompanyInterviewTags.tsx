import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRightIcon, InfoIcon, XIcon } from 'lucide-react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { exactCompanyFrequency } from '@/content/companyFrequency';
import { getInterviewCompany, getProblemCompanyEvidence } from '@/content/companyInterviews';
import { cn } from '@/lib/utils/cn';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useCompanyFrequency } from './useCompanyFrequency';
import './company-interview-tags.css';

type ProblemIdentity = Parameters<typeof getProblemCompanyEvidence>[0];
type EvidenceGroup = ReturnType<typeof getProblemCompanyEvidence>[number];

/** Dated reports first when the viewer's plan includes them, then the dataset. */
function sourcesFor(
  { company, evidence }: EvidenceGroup,
  exact: ReturnType<typeof exactCompanyFrequency>,
) {
  const reports = exact?.reports.filter((report) => report.companyId === company.id) ?? [];
  if (reports.length === 0) return evidence;
  const retrievedAt = evidence[0]?.retrievedAt ?? '';
  return [
    ...reports.map((report) => ({ ...report, retrievedAt })),
    ...evidence.filter((source) => source.kind === 'community-dataset'),
  ];
}

function CompanySources({
  problem,
  groups,
}: {
  problem: ProblemIdentity;
  groups: readonly EvidenceGroup[];
}) {
  const [open, setOpen] = useState(false);
  const exact = exactCompanyFrequency(useCompanyFrequency(open), problem);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    if (!anchor || !panel) return;
    setPosition({
      left: Math.max(12, Math.min(anchor.left, window.innerWidth - panel.width - 12)),
      top: Math.max(12, Math.min(anchor.bottom + 8, window.innerHeight - panel.height - 12)),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    };
    // Same as the tag editor: focusing the dialog emits a document scroll even
    // when nothing moved, and closing on that event eats the opening click.
    const scrollMoved = createScrollMovementGuard([triggerRef.current, panelRef.current]);
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (scrollMoved(event)) close();
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', close, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [close, open]);

  useFocusTrap(open, panelRef, { onEscape: close, restoreFocusRef: triggerRef });

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className="company-interview-tags__sources"
        aria-label="View interview company sources"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
      >
        <InfoIcon aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="company-sources"
            style={position}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="company-sources__header">
              <div>
                <span className="company-sources__eyebrow">Interview intelligence</span>
                <h2 id={titleId}>Reported company interviews</h2>
              </div>
              <button tabIndex={0} type="button" onClick={close} aria-label="Close company sources">
                <XIcon aria-hidden="true" />
              </button>
            </div>
            <p id={descriptionId} className="company-sources__description">
              Community reports associate this problem with these companies. Reports vary by role
              and date; they are not official confirmation or endorsement.
            </p>
            <ul className="company-sources__list">
              {groups.map((group) => {
                const { company } = group;
                return (
                  <li key={company.id}>
                    <div className="company-sources__company">
                      <CompanyAvatar company={company} size="md" />
                      <strong>{company.name}</strong>
                      <span>Community reported</span>
                    </div>
                    <ul>
                      {sourcesFor(group, exact).map((source) => (
                        <li key={`${source.sourceId}-${source.label}`}>
                          {'url' in source && source.url ? (
                            <a href={source.url} target="_blank" rel="noopener noreferrer">
                              <span>{source.label}</span>
                              <ArrowUpRightIcon aria-hidden="true" />
                              <span className="sr-only"> (opens in a new tab)</span>
                            </a>
                          ) : (
                            <span>{source.label}</span>
                          )}
                          <small>
                            {'reportedAt' in source && source.reportedAt
                              ? `Reported ${source.reportedAt} · `
                              : ''}
                            Checked {source.retrievedAt}
                          </small>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}

export function CompanyInterviewTags({
  problem,
  companyIds,
  compact = false,
  showNames = !compact,
  interactive = false,
  maxVisible = 3,
  onSelectCompany,
  className,
}: {
  problem?: ProblemIdentity;
  companyIds?: readonly string[];
  compact?: boolean;
  showNames?: boolean;
  interactive?: boolean;
  maxVisible?: number;
  onSelectCompany?: (companyId: string) => void;
  className?: string;
}) {
  const groups = useMemo(() => (problem ? getProblemCompanyEvidence(problem) : []), [problem]);
  const companies = useMemo(() => {
    if (!companyIds) return groups.map((group) => group.company);
    const resolved = companyIds.flatMap((id) => {
      const company = getInterviewCompany(id);
      return company ? [company] : [];
    });
    return [...new Map(resolved.map((company) => [company.id, company])).values()];
  }, [companyIds, groups]);
  if (companies.length === 0) return null;
  const limit = Math.max(1, Math.floor(maxVisible));
  const visible = companies.slice(0, limit);
  const hidden = companies.slice(limit);
  return (
    <span
      className={cn(
        'company-interview-tags',
        compact && 'company-interview-tags--compact',
        !showNames && 'company-interview-tags--logos',
        className,
      )}
    >
      {problem && (
        <span className={showNames ? 'company-interview-tags__label' : 'sr-only'}>
          Community-reported at
        </span>
      )}
      {visible.map((company) =>
        onSelectCompany ? (
          <button
            tabIndex={0}
            type="button"
            className="company-interview-tags__pill cursor-pointer border-0 bg-transparent p-0 hover:opacity-85"
            key={company.id}
            title={`Filter by ${company.name}`}
            aria-label={`Filter by ${company.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onSelectCompany(company.id);
            }}
          >
            <CompanyAvatar company={company} />
            <span className={showNames ? undefined : 'sr-only'}>
              {showNames ? company.shortName : `${company.name} `}
            </span>
          </button>
        ) : (
          <span className="company-interview-tags__pill" key={company.id} title={company.name}>
            <CompanyAvatar company={company} />
            <span className={showNames ? undefined : 'sr-only'}>
              {showNames ? company.shortName : `${company.name} `}
            </span>
          </span>
        ),
      )}
      {hidden.length > 0 && (
        <span
          className="company-interview-tags__overflow"
          title={hidden.map((company) => company.name).join(', ')}
          aria-label={`${hidden.length} more companies: ${hidden.map((company) => company.name).join(', ')}`}
        >
          +{hidden.length}
        </span>
      )}
      {interactive && problem && groups.length > 0 && (
        <CompanySources problem={problem} groups={groups} />
      )}
    </span>
  );
}

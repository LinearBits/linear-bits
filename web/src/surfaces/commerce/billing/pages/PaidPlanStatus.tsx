/** Who pays for the plan this account is on, and where to manage it. */
export function PaidPlanStatus({
  planName,
  companyPays,
  yearOffer,
  onManage,
}: {
  planName: string;
  companyPays: boolean;
  yearOffer: boolean;
  onManage: () => void;
}) {
  let detail = 'Open billing to switch billing cycle, update payment, or cancel.';
  if (companyPays) {
    detail = 'Your company pays for it. You have nothing to pay or cancel.';
  } else if (yearOffer) {
    detail = 'Open billing to switch this weekly plan to yearly, update payment, or cancel.';
  }
  return (
    <div className="pxp-status" role="status">
      <span className="pxp-status__icon" aria-hidden>
        ★
      </span>
      <div className="pxp-status__copy">
        <strong>{planName} is active on this account</strong>
        <p>{detail}</p>
      </div>
      <button tabIndex={0} type="button" onClick={onManage} className="pxp-status__action">
        {companyPays ? 'Open billing' : 'Manage billing'}
      </button>
    </div>
  );
}

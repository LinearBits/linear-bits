-- Older staff allowances used the unlimited sentinel as an actual monthly grant.
-- Correct only staff's affected calendar periods, including split grants after an upgrade.
DO $$
DECLARE
  staff_id uuid;
  current_balance integer;
  excess bigint;
BEGIN
  FOR staff_id IN
    SELECT c.profile_id
    FROM linear_job.jobtrace_apply_credits c
    JOIN public.profiles p ON p.id = c.profile_id
    WHERE p.is_admin OR p.admin_role IN ('owner', 'admin')
  LOOP
    SELECT balance INTO current_balance
    FROM linear_job.jobtrace_apply_credits
    WHERE profile_id = staff_id
    FOR UPDATE;

    WITH monthly AS (
      SELECT id, delta,
        sum(delta) OVER (PARTITION BY ref_id) AS period_total,
        sum(delta) OVER (PARTITION BY ref_id ORDER BY created_at, id) - delta AS prior_total
      FROM linear_job.jobtrace_credit_ledger
      WHERE profile_id = staff_id
        AND reason = 'monthly_grant'
        AND ref_id ~ '^calendar:[0-9]{4}-(0[1-9]|1[0-2])$'
    ), corrections AS (
      SELECT id, delta, greatest(0, least(delta, 200 - prior_total))::int AS corrected_delta
      FROM monthly
      WHERE period_total = 999999
    ), corrected AS (
      UPDATE linear_job.jobtrace_credit_ledger l
      SET delta = c.corrected_delta
      FROM corrections c
      WHERE l.id = c.id AND c.delta > c.corrected_delta
      RETURNING c.delta - l.delta AS removed
    )
    SELECT coalesce(sum(removed), 0) INTO excess FROM corrected;

    IF excess = 0 THEN
      CONTINUE;
    END IF;

    UPDATE linear_job.jobtrace_apply_credits
    SET balance = greatest(0, current_balance - excess), updated_at = now()
    WHERE profile_id = staff_id;

    -- If past applications spent more than the corrected allowance, write off
    -- that amount so the ledger still reconciles and completed applications stand.
    IF excess > current_balance THEN
      INSERT INTO linear_job.jobtrace_credit_ledger (profile_id, delta, reason, ref_id)
      VALUES (staff_id, excess - current_balance, 'Legacy staff credit write-off', 'staff_monthly_grant_correction');
    END IF;
  END LOOP;
END;
$$;

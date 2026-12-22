-- What a salary component is by law, so that the payroll register and the
-- returns made from it do not depend on what somebody called it. The employee's
-- share (a deduction) and the employer's (an employer contribution) of the same
-- scheme carry the same code. No code ships set: which component is which is
-- the company's to say.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE salary_components ADD COLUMN IF NOT EXISTS statutory_code text;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'salary_components_statutory_code_check' AND conrelid = 'salary_components'::regclass
    ) THEN
        ALTER TABLE salary_components ADD CONSTRAINT salary_components_statutory_code_check
            CHECK (statutory_code IS NULL OR (
                statutory_code IN ('social_insurance', 'pension', 'health_insurance', 'unemployment_insurance', 'other')
                AND component_type <> 'earning'));
    END IF;
END
$erp$;

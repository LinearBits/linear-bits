-- Migration: 20261222160300_erp_journal_schedules.sql
--
-- What a journal's own schedule needs beyond the recurring columns it has:
--   auto_reverse_on        the day the daily job reverses the posted journal;
--                          it stays on a journal the job reversed, which goes
--                          on repeating, and is cleared when a person does;
--   recurring_auto_post    on a repeating journal, post its copies rather than
--                          leave them as drafts; on a copy, still to be posted;
--   recurring_last_amount  what the last copy posts when the parts of a spread
--                          amount do not come out even;
--   schedule_problem       why the job could not post or reverse it.
--
-- Nothing changes for the journals there are: their copies stay drafts and
-- none of them reverses itself.
--
-- Changes to existing tables run inside DO blocks because sqlc cannot resolve
-- an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE journals ADD COLUMN IF NOT EXISTS auto_reverse_on date;
    ALTER TABLE journals ADD COLUMN IF NOT EXISTS recurring_auto_post boolean DEFAULT false NOT NULL;
    ALTER TABLE journals ADD COLUMN IF NOT EXISTS recurring_last_amount numeric(14,4);
    ALTER TABLE journals ADD COLUMN IF NOT EXISTS schedule_problem text;

    ALTER TABLE journals DROP CONSTRAINT IF EXISTS journals_recurring_last_amount_chk;
    ALTER TABLE journals ADD CONSTRAINT journals_recurring_last_amount_chk
        CHECK (recurring_last_amount IS NULL OR recurring_last_amount > 0);

    CREATE INDEX IF NOT EXISTS idx_journals_auto_reverse_due
        ON journals (auto_reverse_on)
        WHERE auto_reverse_on IS NOT NULL AND status = 'posted' AND deleted_at IS NULL;
    CREATE INDEX IF NOT EXISTS idx_journals_recurring_to_post
        ON journals (journal_date, id)
        WHERE recurring_auto_post AND recurring_source_id IS NOT NULL AND status = 'draft' AND deleted_at IS NULL;
END
$erp$;

-- Migration: 20261215163428_pad_company_loop_progress_company_index.sql
CREATE INDEX IF NOT EXISTS company_loop_progress_company_idx
  ON public.company_loop_progress (company_id);

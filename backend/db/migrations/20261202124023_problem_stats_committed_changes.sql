CREATE FUNCTION public.queue_inserted_submission_stats() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.problem_stats_dirty (problem_id)
    SELECT DISTINCT problem_id COLLATE "C" FROM new_submissions ORDER BY 1
    ON CONFLICT (problem_id) DO UPDATE SET touched_at = excluded.touched_at;
    RETURN NULL;
END
$$;

CREATE TRIGGER problem_stats_submissions_inserted
AFTER INSERT ON public.problem_submissions
REFERENCING NEW TABLE AS new_submissions
FOR EACH STATEMENT EXECUTE FUNCTION public.queue_inserted_submission_stats();

CREATE FUNCTION public.queue_corrected_submission_stats() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.problem_stats_dirty (problem_id)
    SELECT DISTINCT id COLLATE "C" FROM unnest(ARRAY[OLD.problem_id, NEW.problem_id]) AS changed(id) ORDER BY 1
    ON CONFLICT (problem_id) DO UPDATE SET touched_at = excluded.touched_at;
    RETURN NULL;
END
$$;

CREATE TRIGGER problem_stats_submission_corrected
AFTER UPDATE ON public.problem_submissions FOR EACH ROW
WHEN ((OLD.id, OLD.problem_id, OLD.profile_id, OLD.language, OLD.verdict, OLD.runtime_ms, OLD.ingested_at)
      IS DISTINCT FROM
      (NEW.id, NEW.problem_id, NEW.profile_id, NEW.language, NEW.verdict, NEW.runtime_ms, NEW.ingested_at))
EXECUTE FUNCTION public.queue_corrected_submission_stats();

INSERT INTO public.problem_stats_dirty (problem_id)
SELECT problem_id FROM (
    SELECT problem_id FROM public.problem_submissions
    UNION SELECT problem_id FROM public.problem_stats
) AS historical
ORDER BY problem_id COLLATE "C"
ON CONFLICT (problem_id) DO NOTHING;

COMMENT ON TABLE public.problem_stats_refresh IS 'Last successful problem statistics refresh. Committed changes are queued transactionally in problem_stats_dirty.';

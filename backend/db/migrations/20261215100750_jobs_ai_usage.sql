ALTER TABLE linear_job.jobtrace_usage_events
    DROP CONSTRAINT jobtrace_usage_events_kind_check,
    ADD CONSTRAINT jobtrace_usage_events_kind_check CHECK (kind IN (
        'kit', 'mock_interview', 'mock_answer', 'follow_up', 'outbound_mail',
        'cover_letter_ai', 'answer_ai'
    ));

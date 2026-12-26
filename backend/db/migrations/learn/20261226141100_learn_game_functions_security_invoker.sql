-- Migration: learn/20261226141100_learn_game_functions_security_invoker.sql
-- Drop unnecessary SECURITY DEFINER and default PUBLIC EXECUTE from the five
-- learn game/achievement helpers so read-only roles (e.g. linear_backup_reader)
-- cannot mutate learn.* tables as the schema owner. None of these tables use
-- RLS, and the runtime role already holds DML on schema learn.

ALTER FUNCTION learn.award_if(uuid, text) SECURITY INVOKER;
ALTER FUNCTION learn.get_or_create_daily_challenge(date) SECURITY INVOKER;
ALTER FUNCTION learn.submit_daily_score(uuid, date, integer) SECURITY INVOKER;
ALTER FUNCTION learn.submit_match_result(text, text, text, jsonb, jsonb) SECURITY INVOKER;
ALTER FUNCTION learn.unlock_achievement(uuid, text) SECURITY INVOKER;

REVOKE EXECUTE ON FUNCTION learn.award_if(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION learn.get_or_create_daily_challenge(date) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION learn.submit_daily_score(uuid, date, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION learn.submit_match_result(text, text, text, jsonb, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION learn.unlock_achievement(uuid, text) FROM PUBLIC;

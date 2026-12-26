-- Migration: collab/20261226005302_collab_rls_force_cleanup.sql
-- Clear orphaned FORCE ROW LEVEL SECURITY on Pad-owned collab tables that have
-- no ENABLE ROW LEVEL SECURITY or policy.

ALTER TABLE IF EXISTS collab.calendly_availability_overrides NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_availability_rules NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_booking_calendar_events NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_booking_outbox NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_booking_reminders NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_calendar_connections NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_calendar_links NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_calendar_oauth_states NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.calendly_event_types NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.collab_boards NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.collab_room_bans NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS collab.interview_sessions NO FORCE ROW LEVEL SECURITY;

-- Migration: 20261220051804_widen_memory_scene_ids.sql
-- Created by `npm run new-migration -- widen_memory_scene_ids`
--
-- A scene id starts with its problem id, so four shipped scenes run past 80
-- characters and a vote or default on them was refused. memory_scene_overrides
-- and memory_scene_retirements already allow 120.

ALTER TABLE public.memory_scene_preferences
    DROP CONSTRAINT IF EXISTS memory_scene_preferences_scene_id_check;

ALTER TABLE public.memory_scene_preferences
    ADD CONSTRAINT memory_scene_preferences_scene_id_check
    CHECK (scene_id ~ '^[a-z0-9][a-z0-9-]{0,119}$'::text);

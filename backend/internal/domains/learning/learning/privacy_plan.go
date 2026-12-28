package learning

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/learning",
		ErasureRules: []privacy.ErasureRule{
			{Table: "learn.learner_profiles", Column: "user_id", Action: privacy.ErasureDelete},
			{Table: "learn.problem_progress", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.problem_attempts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.problem_submissions", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.review_schedule", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learner_problem_tags", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learner_synced_records", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learner_memory_language_progress", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.bookmarks", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_notes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.course_enrollments", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.lesson_reads", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_sync_tombstones", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.assessment_results", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.code_drafts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_run_challenges", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_skill_evidence", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_daily_completions", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_xp_events", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_guest_import_replays", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_activity_days", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_activity_time_zones", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_progress_increments", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_run_challenge_states", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_mistake_journal", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_streak_freezes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_ai_audit", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_ai_saved_replies", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.ai_coach_messages", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.ai_coach_threads", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_ai_daily_usage", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_ai_hint_progress", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.typealong_progress", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_room_choices", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_scene_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.content_reactions", Column: "profile_id", Action: privacy.ErasureDelete},
			// Daily sandbox-run tallies (migration 287) and the terms-acceptance
			// history (migration 288). The acceptance history is the person's own
			// record and goes with them; the ledger of what they accepted is not a
			// financial record, so Art. 17(3)(b) does not apply.
			{Table: "learn.run_token_mints", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_room_study_notes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_room_recall_attempts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_room_drill_scores", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.tech_prep_profiles", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.tech_prep_skill_state", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.tech_prep_quiz_attempts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.tech_prep_question_reviews", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.company_loop_progress", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.profile_achievements", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learner_study_lists", Column: "profile_id", Action: privacy.ErasureDelete},
			// Coaching is a relationship between two people. Whichever of them leaves,
			// the relationship ends — a note about a learner from an educator who no
			// longer exists cannot be shown to anyone, and a share grant with a missing
			// party is an access rule nobody can audit.
			{Table: "learn.learning_assignments", Column: "learner_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_assignments", Column: "educator_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_coaching_notes", Column: "learner_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_coaching_notes", Column: "educator_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_coaching_shares", Column: "learner_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_coaching_shares", Column: "educator_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_memory_decay_telemetry", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.learning_memory_decay_alert_log", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.study_group_passes", Column: "creator_id", Action: privacy.ErasureDelete,
				Reason: "The creator's cohort; deleting it cascades its memberships."},
			{Table: "learn.study_group_members", Column: "profile_id", Action: privacy.ErasureDelete,
				Reason: "Their membership in a cohort created by someone else."},
			// Every byline below is cleared by the profile column that names the
			// operator, and only that operator's address goes with it: memory_scene_
			// overrides carries two bylines, and erasing the author must not blank the
			// editor's.
			{Table: "learn.problem_memory_cards", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.study_events", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.memory_house_tours", Column: "profile_id", Action: privacy.ErasureDelete},
			// Memory-room and scene edits are operator authoring. The content is the
			// product's, not the operator's, so it stays; the byline does not.
			{
				Table: "learn.memory_room_annotations", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_room_annotations
   set updated_by_profile_id = null, updated_by_email = null
 where updated_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; updated_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_room_overrides", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_room_overrides
		   set updated_by_profile_id = null, updated_by_email = null
		 where updated_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; updated_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_scene_display", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_scene_display
		   set updated_by_profile_id = null, updated_by_email = null
		 where updated_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; updated_by_email is a direct identifier.",
			},
			{
				Table: "learn.problem_verifications", Column: "verified_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.problem_verifications
		   set verified_by_profile_id = null, verified_by_email = null
		 where verified_by_profile_id = $1`,
				Reason: "A staff review of product content; the seal stays, the reviewer's byline goes. verified_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_scene_overrides", Column: "created_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_scene_overrides
		   set created_by_profile_id = null, created_by_email = null
		 where created_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; created_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_scene_overrides", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_scene_overrides
		   set updated_by_profile_id = null, updated_by_email = null
		 where updated_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; updated_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_scene_retirements", Column: "retired_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_scene_retirements
		   set retired_by_profile_id = null, retired_by_email = null
		 where retired_by_profile_id = $1`,
				Reason: "Authored product content with an operator byline; retired_by_email is a direct identifier.",
			},
			{
				Table: "learn.memory_scene_images", Column: "created_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.memory_scene_images
		   set created_by_profile_id = null, created_by_email = null
		 where created_by_profile_id = $1`,
				Reason: "Uploaded product artwork with an operator byline; created_by_email is a direct identifier.",
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// The columns here are the ones the table actually has. The query this
				// replaced selected `solved` and `score`, which problem_progress has
				// never had, so it errored on every call — and because the caller
				// discarded the error, the export simply returned without a learn
				// section. Both learn queries were dead in exactly this way.
				Key: "learning_progress", Table: "learn.problem_progress",
				SQL: `select problem_id, attempts, correct, streak, best_streak, mastered,
		                     run_passed, last_attempt_at, updated_at
		                from learn.problem_progress where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "learning_bookmarks", Table: "learn.bookmarks",
				SQL: `select item_id, created_at from learn.bookmarks
		                where profile_id = $1 order by created_at desc`,
			},
			{
				// Their own code. The single most obviously-theirs thing the account
				// holds, and it was not in the export at all.
				Key: "problem_submissions", Table: "learn.problem_submissions",
				SQL: `select problem_id, language, verdict, code, cases_passed, cases_total,
		                     runtime_ms, created_at
		                from learn.problem_submissions where profile_id = $1
		                order by created_at desc`,
			},
			{
				Key: "problem_tags", Table: "learn.learner_problem_tags",
				SQL: `select item_id, tags, updated_at from learn.learner_problem_tags
		                where profile_id = $1 order by updated_at desc`,
			},
			{
				// Scratch pads, run history and type-along records saved to the account.
				Key: "learner_synced_records", Table: "learn.learner_synced_records",
				SQL: `select collection, record_key, body, client_updated_at, updated_at
		                from learn.learner_synced_records where profile_id = $1
		                order by collection, record_key`,
			},
			{
				// The review schedule is the product's model of this person's memory, and
				// the thing they would most want if they left for a competitor — which is
				// exactly what portability is for.
				Key: "review_schedule", Table: "learn.review_schedule",
				SQL: `select problem_id, due, interval_days, reps, fsrs, updated_at
		                from learn.review_schedule where profile_id = $1
		                order by due`,
			},
			{
				Key: "memory_scene_preferences", Table: "learn.memory_scene_preferences",
				SQL: `select problem_id, scene_id, reaction, is_default, created_at, updated_at
		                from learn.memory_scene_preferences where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "content_reactions", Table: "learn.content_reactions",
				SQL: `select entity_type, entity_id, reaction, created_at, updated_at
		                from learn.content_reactions where profile_id = $1
		                order by updated_at desc`,
			},
			{
				// Their own sentence for each memory room. Cleared notes are tombstones
				// with no words left in them, so only live rows are theirs to take.
				Key: "memory_room_notes", Table: "learn.memory_room_study_notes",
				SQL: `select item_id, body, updated_at from learn.memory_room_study_notes
		                where profile_id = $1 and deleted_at is null
		                order by updated_at desc`,
			},
			{
				Key: "memory_room_recall_attempts", Table: "learn.memory_room_recall_attempts",
				SQL: `select item_id, attempt_at, grades, updated_at
		                from learn.memory_room_recall_attempts
		                where profile_id = $1 and deleted_at is null
		                order by attempt_at desc`,
			},
			{
				Key: "memory_room_drill_scores", Table: "learn.memory_room_drill_scores",
				SQL: `select item_id, kind, score_at, score, rounds, elapsed_ms
		                from learn.memory_room_drill_scores where profile_id = $1
		                order by score_at desc`,
			},
			{
				Key: "achievements", Table: "learn.profile_achievements",
				SQL: `select achievement_id, unlocked_at from learn.profile_achievements
		                where profile_id = $1 order by unlocked_at`,
			},
			{
				Key: "xp_events", Table: "learn.learning_xp_events",
				SQL: `select earned_on, source, amount, created_at
		                from learn.learning_xp_events where profile_id = $1
		                order by earned_on desc`,
			},
			{
				Key: "typealong_progress", Table: "learn.typealong_progress",
				SQL: `select item_id, best_progress, required, updated_at
		                from learn.typealong_progress where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "ai_history", Table: "learn.learning_ai_audit",
				SQL: `select mode, item_id, hint_level, provider, requested_at, completed_at
		                from learn.learning_ai_audit where profile_id = $1
		                order by requested_at desc`,
			},
			{
				Key: "ai_saved_replies", Table: "learn.learning_ai_saved_replies",
				SQL: `select item_id, mode, hint_level, policy_version, provider, model,
		                     answer_text, created_at, updated_at
		                from learn.learning_ai_saved_replies where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "ai_coach_threads", Table: "learn.ai_coach_threads",
				SQL: `select id, title, context_kind, context_item_id, context_meta, created_at, updated_at
		                from learn.ai_coach_threads where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "ai_coach_messages", Table: "learn.ai_coach_messages",
				SQL: `select id, thread_id, seq, role, content, tool_call_id, tool_name,
		                     tool_calls, tool_trace, citations, provider, model, is_error, created_at
		                from learn.ai_coach_messages where profile_id = $1
		                order by thread_id, seq`,
			},
			{
				Key: "activity_days", Table: "learn.learning_activity_days",
				SQL: `select day, kind, first_at, count
		                from learn.learning_activity_days where profile_id = $1
		                order by day desc, kind`,
			},
			{
				Key: "activity_time_zone", Table: "learn.learning_activity_time_zones",
				SQL: `select time_zone, updated_at
		                from learn.learning_activity_time_zones where profile_id = $1`,
			},
			{
				Key: "mistake_journal", Table: "learn.learning_mistake_journal",
				SQL: `select id, source_kind, item_id, title, topic, root_cause, prompt_excerpt,
		                     takeaway, confidence, next_review_at, review_count, resolved_at,
		                     created_at, updated_at
		                from learn.learning_mistake_journal where profile_id = $1
		                order by created_at desc`,
			},
			{
				// What a coach wrote about them is their personal data (Art. 15) even
				// though they did not write it. The coach is named by id only.
				Key: "coaching_notes_about_me", Table: "learn.learning_coaching_notes",
				SQL: `select educator_profile_id, body, created_at, updated_at
		                from learn.learning_coaching_notes where learner_profile_id = $1
		                order by created_at desc`,
			},
			{
				Key: "streak_freezes", Table: "learn.learning_streak_freezes",
				SQL: `select freeze_date, source, created_at
		                from learn.learning_streak_freezes where profile_id = $1
		                order by freeze_date desc`,
			},
			{
				Key: "tech_prep_profile", Table: "learn.tech_prep_profiles",
				SQL: `select category_order, study_pack_items, updated_at
		                from learn.tech_prep_profiles where profile_id = $1`,
			},
			{
				Key: "tech_prep_skills", Table: "learn.tech_prep_skill_state",
				SQL: `select skill_id, mastery, starred, flashcards_reviewed, incidents_solved,
		                     practiced_question_ids, notes, updated_at
		                from learn.tech_prep_skill_state where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "tech_prep_attempts", Table: "learn.tech_prep_quiz_attempts",
				SQL: `select id, skill_id, mode, score, total, duration_seconds, created_at
		                from learn.tech_prep_quiz_attempts where profile_id = $1
		                order by created_at desc`,
			},
			{
				Key: "tech_prep_question_reviews", Table: "learn.tech_prep_question_reviews",
				SQL: `select question_id, skill_id, due, interval_days, reps, last_rating, updated_at
		                from learn.tech_prep_question_reviews where profile_id = $1
		                order by due`,
			},
			{
				Key: "company_loop_progress", Table: "learn.company_loop_progress",
				SQL: `select company_id, target_level, completed_round_ids, notes, updated_at
		                from learn.company_loop_progress where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "code_drafts", Table: "learn.code_drafts",
				SQL: `select item_id, language, code, updated_at from learn.code_drafts
		                where profile_id = $1 order by updated_at desc`,
			},
			{
				Key: "learning_notes", Table: "learn.learning_notes",
				SQL: `select item_id, kind, body, updated_at from learn.learning_notes
		                where profile_id = $1 order by updated_at desc`,
			},
			{
				Key: "course_enrollments", Table: "learn.course_enrollments",
				SQL: `select course_id, enrolled_at, last_item_id, progress, completed_at, updated_at
		                from learn.course_enrollments where profile_id = $1
		                order by enrolled_at`,
			},
			{
				Key: "lesson_reads", Table: "learn.lesson_reads",
				SQL: `select item_id, read_at from learn.lesson_reads
		                where profile_id = $1 order by read_at desc`,
			},
			{
				Key: "assessment_results", Table: "learn.assessment_results",
				SQL: `select checkpoint_id, best_pct, attempts, passed_at, updated_at
		                from learn.assessment_results where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "memory_decay_telemetry", Table: "learn.learning_memory_decay_telemetry",
				SQL: `select room_slug, last_reviewed_at, stability_days, difficulty,
                     retention_probability, decay_alert_due_at, decay_alert_sent_at,
                     created_at, updated_at
                from learn.learning_memory_decay_telemetry where profile_id = $1
                order by room_slug`,
			},
			{
				Key: "memory_decay_alerts", Table: "learn.learning_memory_decay_alert_log",
				SQL: `select room_slug, sent_at, channel, delivered
                from learn.learning_memory_decay_alert_log where profile_id = $1
                order by sent_at desc`,
			},
			{
				Key: "study_group_passes", Table: "learn.study_group_passes",
				SQL: `select id, cohort_name, invite_code, required_members, current_members,
                     unlocked_at, expires_at, created_at
                from learn.study_group_passes where creator_id = $1
                order by created_at desc`,
			},
			{
				Key: "study_group_memberships", Table: "learn.study_group_members",
				SQL: `select cohort_id, joined_at
                from learn.study_group_members where profile_id = $1
                order by joined_at desc`,
			},
			{
				Key: "memory_cards", Table: "learn.problem_memory_cards",
				SQL: `select problem_id, personal_title, personal_body, personal_updated_at,
                     created_at, updated_at
                from learn.problem_memory_cards where profile_id = $1
                order by updated_at desc`,
			},
			{
				Key: "study_lists", Table: "learn.learner_study_lists",
				SQL: `select l.title, l.description, l.color, l.created_at, l.updated_at,
		                     coalesce((
		                       select jsonb_agg(to_jsonb(i) order by i.position, i.item_id)
		                       from (
		                         select item_id, position, added_at
		                         from learn.learner_study_list_items where list_id = l.id
		                       ) i
		                     ), '[]'::jsonb) as items
		                from learn.learner_study_lists l where l.profile_id = $1
		                order by l.updated_at desc`,
			},
		},
		//nolint:gosec // G101: table documentation strings, not credentials.
		ExportExempt: map[string]string{
			// Credentials and one-shot tokens. Exporting a live session or reset token
			// would hand a copy of the account to whoever reads the file.
			"learn.learning_run_challenges": "Single-use run-attestation nonces.",
			// Derived or duplicated: exporting them would repeat what another key holds.
			"learn.learning_skill_evidence":          "Projection off problem_attempts, which is exported.",
			"learn.problem_attempts":                 "Superseded by problem_submissions and learning_progress, which carry the same events with their content.",
			"learn.learning_daily_completions":       "Derived from xp_events, which is exported.",
			"learn.learning_ai_daily_usage":          "Daily counters derived from ai_history, which is exported.",
			"learn.learning_ai_hint_progress":        "High-water mark derived from ai_history.",
			"learn.learning_guest_import_replays":    "Idempotency log for a one-time signup merge, not authored content.",
			"learn.learning_progress_increments":     "Idempotency log for practice-counter syncs; the counters are in learning_progress, which is exported.",
			"learn.learning_run_challenge_states":    "Source binding and judge-fault releases of single-use run-attestation nonces.",
			"learn.run_token_mints":                  "Per-day count of sandbox runs used for the cost ceiling; an operational tally, not authored content.",
			"learn.learner_memory_language_progress": "Position in a guided sequence, derived from learning_progress.",
			"learn.memory_room_choices":              "Which room art was picked for a problem; a display preference.",
			"learn.learning_sync_tombstones":         "Sync bookkeeping: when a note, draft, read or memory cue was deleted, so devices drop their copy; nothing authored remains.",
			"learn.learning_assignments":             "A coaching relationship with another person, who has their own export.",
			"learn.learning_coaching_shares":         "An access grant between two people.",
			"learn.study_events":                     "High-volume telemetry behind learning_progress and xp_events; the aggregates are exported instead.",
			"learn.memory_house_tours":               "Position in a guided sequence.",
			"learn.learner_profiles":                 "Derived XP and level balance recomputed from learning_xp_events, which is exported.",
		},
	}
}

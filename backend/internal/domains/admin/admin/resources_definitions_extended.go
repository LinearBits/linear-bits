package admin

func buildExtendedResources() []resourceDef {
	return []resourceDef{
		// ---------------- Interview & prep ----------------
		{
			Name: "interview_sessions", Label: "Interview sessions", Group: "Interview", Icon: "Video",
			Description: "Interview whiteboard sessions. Active rows unused for INTERVIEW_IDLE_DAYS are ended automatically unless a confirmed booking still covers the room.",
			Table:       "public.interview_sessions", PK: "id", PKType: ftUUID,
			DefaultSort: "updated_at", DefaultOrder: "desc",
			Searchable: []string{"title", "room_code"},
			// Interview Ops owns lifecycle writes (reopen must rotate guest_token,
			// reset admissions, and check board quota); generic PATCH stays blocked.
			Perm:         permInterviewRead,
			MutationMode: mutationDomainOnly,
			ManagedBy:    "Interview Ops",
			Fields: []resourceField{
				ro("id", ftUUID), ro("owner_profile_id", ftUUID), ro("room_code", ftText),
				ed("title", ftText), enum("status", "active", "ended"),
				ed("guest_link_enabled", ftBool), ed("canvas_locked", ftBool),
				ed("notes", ftText),
				// Closed vocabulary, mirroring the product's Recommendation type
				// in linear-bits web/src/platform/api/interviewApi.ts (Unset /
				// Strong hire / Hire / Lean hire / No hire). The column is plain
				// text in SQL and the interview write path only length-caps it,
				// so this registry is the only thing keeping admin PATCHes from
				// rejecting values the product already stores. Keep it in sync
				// with that TS union — see TestInterviewRecommendationEnum.
				enum("recommendation", "", "strong_hire", "hire", "lean_hire", "no_hire"),
				ro("brief", ftJSON), ro("questions", ftJSON), ro("rubric", ftJSON),
				ro("timeline", ftJSON), ro("settings", ftJSON),
				ro("created_at", ftTime), ro("updated_at", ftTime), ro("ended_at", ftTime),
			},
		},
		{
			Name: "interview_participants", Label: "Interview participants", Group: "Interview", Icon: "Users",
			Description: "Host and guest join evidence for whiteboard sessions — read-only and list-only because the key is a (session_id, profile_id) pair.",
			Table:       "public.interview_participants", PKType: ftUUID, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "last_seen_at", DefaultOrder: "desc",
			// The registry cannot express the real (session_id, profile_id) key, so
			// PK stays empty and the explorer never opens an ambiguous single-row URL.
			OrderTiebreak: []string{"session_id", "profile_id"},
			Searchable:    []string{"role"},
			Perm:          permInterviewRead,
			Fields: []resourceField{
				ro("session_id", ftUUID), ro("profile_id", ftUUID),
				ro("role", ftText),
				ro("admission_status", ftText), ro("display_name", ftText),
				ro("first_joined_at", ftTime), ro("last_seen_at", ftTime),
			},
		},
		{
			Name: "prep_plans", Label: "Prep plans", Group: "Interview", Icon: "ListTodo",
			Description: "Learner progress clones started from curated plan templates (content is read-only in Learn).",
			Table:       "public.prep_plans", PK: "id", PKType: ftUUID,
			DefaultSort: "updated_at", DefaultOrder: "desc",
			Searchable: []string{"title", "notes"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("owner_profile_id", ftUUID),
				ed("title", ftText), ed("notes", ftText),
				ro("origin", ftText),
				ro("source_template_id", ftText),
				ro("created_at", ftTime), ro("updated_at", ftTime),
			},
		},
		{
			Name: "plan_templates", Label: "Plan templates", Group: "Interview", Icon: "BookMarked",
			Description: "Curated default study plans shown on Learn /learn/plans. Use Content Studio > Plan templates for validated aggregate changes.",
			Table:       "public.plan_templates", PK: "id", PKType: ftText,
			MutationMode: mutationDomainOnly, ManagedBy: "Content Studio > Plan templates",
			DefaultSort: "sort_order", DefaultOrder: "asc",
			Searchable: []string{"id", "title", "tagline"},
			Perm:       permAdmin,
			Fields: []resourceField{
				req("id", ftText),
				req("title", ftText),
				ed("tagline", ftText),
				ed("icon", ftText),
				ed("accent", ftText),
				ed("target_minutes", ftInt),
				ed("sort_order", ftInt),
				// The curated free set lives on whichever template carries this
				// flag. A partial unique index allows only one, so moving it is a
				// two-step (clear the old, then set the new); setting a second
				// answers 400 "a row with that key already exists" rather than
				// silently splitting the free set across two templates.
				ed("is_free_set", ftBool),
				ed("published_at", ftTime),
				ro("created_at", ftTime),
				ro("updated_at", ftTime),
				ro("archived_at", ftTime),
				ro("version", ftBigint),
			},
		},
		{
			Name: "plan_template_items", Label: "Plan template items", Group: "Interview", Icon: "ListOrdered",
			Description: "Ordered problem membership for curated plan templates. Use Content Studio > Plan templates so order and parent revision stay atomic.",
			Table:       "public.plan_template_items", PK: "id", PKType: ftUUID,
			MutationMode: mutationDomainOnly, ManagedBy: "Content Studio > Plan templates",
			DefaultSort: "position", DefaultOrder: "asc",
			Searchable: []string{"template_id", "item_id"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID),
				req("template_id", ftText),
				req("item_id", ftText),
				ed("position", ftInt),
			},
		},
		{
			Name: "canvases", Label: "Canvases", Group: "Interview", Icon: "PenTool",
			Description: "Saved collaborative canvases (doc hidden).",
			Table:       "crm_ops.collab_boards", PK: "id", PKType: ftUUID,
			RowFilter:   "board_kind = 'canvas'",
			DefaultSort: "updated_at", DefaultOrder: "desc",
			Searchable: []string{"title", "room_code"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("owner_profile_id", ftUUID), ro("room_code", ftText),
				ed("title", ftText), ro("created_at", ftTime), ro("updated_at", ftTime),
			},
		},

		// ---------------- Learning activity ----------------
		{
			Name: "problem_attempts", Label: "Problem attempts", Group: "Learning", Icon: "Target",
			Description: "Every practice attempt with correctness and timing — read-only.",
			Table:       "public.problem_attempts", PK: "id", PKType: ftUUID, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "created_at", DefaultOrder: "desc",
			Searchable: []string{"problem_id", "kind"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("profile_id", ftUUID), ro("problem_id", ftText),
				ro("kind", ftText), ro("correct", ftBool), ro("duration_ms", ftInt),
				ro("detail", ftJSON), ro("created_at", ftTime),
			},
		},
		{
			Name: "study_events", Label: "Study events", Group: "Learning", Icon: "BookOpen",
			Description: "Raw learning-activity event stream — read-only.",
			Table:       "public.study_events", PK: "id", PKType: ftUUID, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "created_at", DefaultOrder: "desc",
			Searchable: []string{"kind"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("profile_id", ftUUID), ro("kind", ftText),
				ro("payload", ftJSON), ro("created_at", ftTime),
			},
		},
		{
			// NOT public.daily_challenges — that is the Arcade table (game_id /
			// seed / config) already registered under the Arcade group. This is
			// the Learn app's server-authoritative daily pick.
			Name: "learning_daily_challenges", Label: "Learn daily pick", Group: "Learning", Icon: "CalendarCheck",
			Description: "Learn app: one catalog item per UTC day, identical for every learner. Separate from the Arcade \"Daily challenges\" table.",
			Table:       "public.learning_daily_challenges", PK: "challenge_date", PKType: ftDate, ReadOnly: true,
			DefaultSort: "challenge_date", DefaultOrder: "desc",
			Searchable: []string{"item_id"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("challenge_date", ftDate), ro("item_id", ftText), ro("created_at", ftTime),
			},
		},
		{
			Name: "problem_submissions", Label: "Problem submissions", Group: "Learning", Icon: "Code",
			Description: "Durable per-learner graded-run history including source — read-only. Learner-reported, so never authoritative for run_passed or credentials.",
			Table:       "public.problem_submissions", PK: "id", PKType: ftUUID, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "ingested_at", DefaultOrder: "desc",
			Searchable: []string{"problem_id", "verdict", "language"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("profile_id", ftUUID), ro("problem_id", ftText),
				ro("language", ftText), ro("verdict", ftText),
				ro("cases_passed", ftInt), ro("cases_total", ftInt), ro("runtime_ms", ftInt),
				ro("content_version", ftText),
				// Source blob: heavyColumns already drops "code" from list
				// projections; it stays visible in the detail sheet.
				ro("code", ftText),
				ro("created_at", ftTime), ro("ingested_at", ftTime),
			},
		},
		{
			// Composite primary key (problem_id, language), which this registry
			// cannot express — PK stays empty so the explorer treats it as a
			// list/filter surface and never builds a single-row URL for it.
			Name: "problem_stats", Label: "Problem stats", Group: "Learning", Icon: "Activity",
			Description: "Precomputed per-(problem, language) submission stats; language \"\" is the all-languages rollup. Read-only and list-only — the key is a (problem_id, language) pair, so there is no single-row view.",
			Table:       "public.problem_stats", PKType: ftText, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "computed_at", DefaultOrder: "desc",
			// computed_at is written per recompute batch, so thousands of rows
			// share one value; the composite key restores a total order.
			OrderTiebreak: []string{"problem_id", "language"},
			Searchable:    []string{"problem_id", "language"},
			Perm:          permAdmin,
			Fields: []resourceField{
				ro("problem_id", ftText), ro("language", ftText),
				ro("attempts", ftInt), ro("accepted", ftInt),
				ro("distinct_attempters", ftInt), ro("distinct_solvers", ftInt),
				ro("runtime_samples", ftInt),
				// 101-point percentile ladder: too wide for a list cell.
				{Name: "runtime_ladder_ms", Type: ftArray, Heavy: true},
				ro("computed_at", ftTime),
			},
		},
		{
			Name: "credentials", Label: "Credentials", Group: "Learning", Icon: "IdCard",
			Description: "Issued, publicly verifiable proof pages (problem / track / interview / certification). Read-only: issuance and revocation are signed operations owned by the credential service, not generic row edits. The signed JWS artifact is deliberately not projected here.",
			Table:       "public.credentials", PK: "id", PKType: ftUUID, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "issued_at", DefaultOrder: "desc",
			Searchable: []string{"public_slug", "subject_kind", "status"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("profile_id", ftUUID), ro("evidence_id", ftUUID),
				ro("subject_kind", ftText), ro("status", ftText),
				ro("public_slug", ftText), ro("format", ftText), ro("signing_key_id", ftText),
				ro("attested_by_profile_id", ftUUID),
				ro("issued_at", ftTime), ro("revoked_at", ftTime), ro("revocation_reason", ftText),
			},
		},

		// ---------------- Scheduling ----------------
		{
			Name: "calendly_event_types", Label: "Event types", Group: "Scheduling", Icon: "CalendarClock",
			Description: "Shareable booking links. Changes belong to the scheduling workflow.",
			Table:       "crm_ops.calendly_event_types", PK: "id", PKType: ftUUID,
			MutationMode: mutationDomainOnly, ManagedBy: "Scheduling",
			DefaultSort: "updated_at", DefaultOrder: "desc",
			Searchable: []string{"title", "description"},
			Perm:       permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("owner_profile_id", ftUUID), ro("public_token", ftText),
				ed("link_enabled", ftBool), enum("status", "active", "archived"),
				ed("title", ftText), ed("description", ftText), ed("duration_minutes", ftInt),
				ed("timezone", ftText), ed("location", ftText), ed("color", ftText),
				ro("created_at", ftTime), ro("updated_at", ftTime),
			},
		},
		{
			Name: "calendly_bookings", Label: "Bookings", Group: "Scheduling", Icon: "CalendarCheck",
			Description: "Invitee reservations. Changes belong to the scheduling workflow.",
			Table:       "crm_ops.appointments", PK: "id", PKType: ftText,
			MutationMode: mutationDomainOnly, ManagedBy: "Scheduling",
			DefaultSort: "appointment_start", DefaultOrder: "desc",
			Searchable: []string{"invitee_name", "invitee_email"},
			Perm:       permAdmin,
			RowFilter:  `booking_origin = 'calendly'`,
			Fields: []resourceField{
				ro("id", ftText), ro("event_type_id", ftUUID), ro("owner_profile_id", ftUUID),
				ro("appointment_start", ftTime), ro("appointment_end", ftTime),
				ro("invitee_name", ftText), ro("invitee_email", ftText), ro("invitee_timezone", ftText),
				enum("status", "confirmed", "canceled"), ro("created_at", ftTime),
			},
		},
		{
			Name: "calendly_availability_rules", Label: "Availability rules", Group: "Scheduling", Icon: "Clock",
			Description: "Weekly recurring availability windows. Changes belong to the scheduling workflow.",
			Table:       "crm_ops.calendly_availability_rules", PK: "id", PKType: ftUUID,
			MutationMode: mutationDomainOnly, ManagedBy: "Scheduling",
			DefaultSort: "day_of_week", DefaultOrder: "asc",
			Perm: permAdmin,
			Fields: []resourceField{
				ro("id", ftUUID), ro("owner_profile_id", ftUUID),
				ed("day_of_week", ftInt), ed("start_minute", ftInt), ed("end_minute", ftInt),
				ro("created_at", ftTime),
			},
		},

		// ---------------- System ----------------
		{
			Name: "pages", Label: "Pages", Group: "System", Icon: "FileText",
			Description: "CMS marketing / help pages. Mutations use the validated Pages & Docs API.",
			Table:       "public.pages", PK: "id", PKType: ftUUID,
			ReadOnly:    true,
			DefaultSort: "updated_at", DefaultOrder: "desc",
			Searchable: []string{"slug", "title", "summary"},
			Perm:       permContent,
			Fields: []resourceField{
				ro("id", ftUUID), req("slug", ftText), req("title", ftText),
				ed("summary", ftText), ed("content", ftJSON), ed("published", ftBool),
				ro("created_at", ftTime), ro("updated_at", ftTime),
			},
		},
		{
			Name: "product_feedback", Label: "Feedback", Group: "System", Icon: "MessageSquareHeart",
			// Read-only here on purpose: status and resolved_at are coupled by a CHECK
			// constraint, so triage goes through the Feedback workbench which keeps
			// them consistent. This entry exists for search and drill-through.
			Description: "Visitor and user feedback with the page context it was reported from (triage in the Feedback module).",
			Table:       "crm_ops.tickets", PK: "id", PKType: ftText, ReadOnly: true,
			DefaultSort: "created_at", DefaultOrder: "desc",
			Searchable: []string{"reference", "subject", "description", "path"},
			Perm:       permFeedback,
			RowFilter:  `ticket_origin = 'product_feedback'`,
			Fields: []resourceField{
				ro("id", ftText), ro("reference", ftText), ro("reporter_profile_id", ftUUID),
				ro("kind", ftText), ro("severity", ftText), ro("rating", ftInt),
				ro("subject", ftText), ro("description", ftText),
				ro("contact_email", ftText), ro("allow_contact", ftBool),
				ro("status", ftText), ro("priority", ftText),
				ro("app", ftText), ro("route", ftText), ro("path", ftText),
				ro("page_title", ftText), ro("app_version", ftText), ro("context", ftJSON),
				ro("user_agent", ftText), ro("assignee_profile_id", ftUUID),
				ro("admin_note", ftText), ro("resolution", ftText),
				ro("resolved_at", ftTime), ro("created_at", ftTime), ro("updated_at", ftTime),
			},
		},
		{
			Name: "site_config", Label: "Site config", Group: "System", Icon: "Settings",
			Description: "Global key/value site configuration (read-only; use the typed Config workbench).",
			Table:       "public.site_config", PK: "key", PKType: ftText,
			MutationMode: mutationDomainOnly, ManagedBy: "Config workbench",
			DefaultSort: "key", DefaultOrder: "asc",
			Searchable: []string{"key"},
			Perm:       permAdmin,
			// The admin-domain allow-list is owner-only everywhere else
			// (GET /api/admin/access); a database:view grant must not read it
			// here as a raw row.
			RowFilter: `"key" <> '` + siteConfigAdminAccessKey + `'`,
			Fields: []resourceField{
				req("key", ftText), ed("value", ftJSON), ro("updated_at", ftTime),
			},
		},
		{
			Name: "stripe_webhook_events", Label: "Stripe events", Group: "Billing", Icon: "Webhook",
			Description: "Processed Stripe webhook events with payload + outcome (read-only).",
			Table:       "billing.stripe_webhook_events", PK: "event_id", PKType: ftText, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "processed_at", DefaultOrder: "desc",
			Searchable: []string{"event_id", "event_type"},
			Perm:       permBilling,
			Fields: []resourceField{
				ro("event_id", ftText), ro("event_type", ftText), ro("status", ftText),
				ro("error", ftText), ro("payload", ftJSON), ro("processed_at", ftTime),
			},
		},
		{
			Name: "plan_catalog", Label: "Plan catalog", Group: "Billing", Icon: "CreditCard",
			Description: "Subscription plans, prices, and feature entitlements. Changes belong to Billing Catalog, which holds its own grant and validates the price books.",
			Table:       "public.plan_catalog", PK: "id", PKType: ftText,
			// Prices are the Billing Catalog grant's to change. Left generic, a
			// database:manage admin could reprice a plan without it.
			MutationMode: mutationDomainOnly, ManagedBy: "Billing Catalog",
			DefaultSort: "sort_order", DefaultOrder: "asc",
			Searchable: []string{"id", "name"},
			Perm:       permAdmin,
			Fields: []resourceField{
				req("id", ftText), req("name", ftText), ed("price_cents", ftInt),
				ed("description", ftText), ed("features", ftArray), ed("sort_order", ftInt),
				ro("updated_at", ftTime),
			},
		},
		{
			Name: "credit_pack_catalog", Label: "Credit packs", Group: "Billing", Icon: "Coins",
			Description: "Purchasable assisted-apply credit packs. Changes belong to Billing Catalog.",
			Table:       "public.credit_pack_catalog", PK: "id", PKType: ftText,
			MutationMode: mutationDomainOnly, ManagedBy: "Billing Catalog",
			DefaultSort: "sort_order", DefaultOrder: "asc",
			Searchable: []string{"id"},
			Perm:       permAdmin,
			Fields: []resourceField{
				req("id", ftText), ed("credits", ftInt), ed("price_cents", ftInt),
				ed("sort_order", ftInt), ro("updated_at", ftTime),
			},
		},
		{
			// NoGlobalSearch: the largest append-only table, and an unindexable
			// ilike over it on every palette query. Its own list view keeps the
			// per-column filters.
			Name: "admin_audit_log", Label: "Audit log", Group: "System", Icon: "ScrollText",
			Description: "Every privileged admin and enterprise action, with before/after snapshots (read-only).",
			Table:       "kernel.audit_logs", PK: "seq_id", PKType: ftBigint, ReadOnly: true, NoGlobalSearch: true,
			DefaultSort: "seq_id", DefaultOrder: "desc",
			Searchable: []string{"actor_email", "actor_profile_id", "action", "resource", "record_id", "summary", "request_id"},
			Perm:       permAdmin,
			// A change to the allowed admin domains snapshots the domain list
			// in before/after. Those domains are owner-only (Admin Access, and
			// the site_config scope above), so the explorer leaves the rows out
			// rather than hand them to every Database viewer. The activity feed
			// still lists them: it carries the summary, never the snapshots.
			RowFilter: `coalesce("resource", '') <> 'admin_access'`,
			Fields: []resourceField{
				ro("seq_id", ftBigint), ro("source_domain", ftText), ro("actor_profile_id", ftUUID), ro("actor_email", ftText), ro("actor_role", ftText),
				ro("action", ftText), ro("resource", ftText), ro("record_id", ftText),
				ro("summary", ftText), ro("before_json", ftJSON), ro("after_json", ftJSON),
				ro("ip_address", ftText), ro("user_agent", ftText), ro("request_id", ftText), ro("created_at", ftTime),
			},
		},
	}
}

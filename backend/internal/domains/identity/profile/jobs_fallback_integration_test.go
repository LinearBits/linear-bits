package profile

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// A binary built without Jobs (-tags no_jobs) still migrates the linear_job
// schema, and a database that once ran with Jobs keeps its rows. Account
// erasure must remove them with no Jobs code to say how. These run the real
// erasure path with no plan registered, in either build.

// jobsFallbackAccounts are disjoint from the erasureCases fixtures.
func jobsFallbackAccounts() (leavers []erasureAccount, bystander erasureAccount) {
	return []erasureAccount{erasureAccountN(21), erasureAccountN(22)}, erasureAccountN(23)
}

// jobsFallbackRows are the rows seedJobsFallback writes for one account.
func jobsFallbackRows(a erasureAccount) []erasureRow {
	return []erasureRow{
		{"linear_job.jobtrace_applicant_profile", "profile_id", a.id},
		{"linear_job.resumes", "id", a.rowID(51)},
		{"linear_job.jobtrace_applications", "id", a.rowID(52)},
		{"linear_job.jobtrace_credit_ledger", "ref_id", a.token("ledger")},
		{"linear_job.jobtrace_imports", "id", a.rowID(54)},
		{"linear_job.jobtrace_email_apply_resolution_audit", "operation_id", a.rowID(55)},
		{"linear_job.employer_organizations", "id", a.rowID(56)},
		{"linear_job.jobtrace_jobs", "id", a.rowID(58)},
		{"linear_job.jobtrace_companies", "id", a.rowID(57)},
		{"linear_job.jobtrace_apply_identity_attempts", "profile_id", a.id},
	}
}

func (e *erasureEnv) seedJobsFallback(t *testing.T, a erasureAccount) {
	t.Helper()
	e.seedAccount(t, a)
	e.exec(t, `insert into linear_job.jobtrace_applicant_profile (profile_id, full_name, email, gender)
values ($1, $2, $3, 'female')`, a.id, a.name, a.email)
	e.exec(t, `insert into linear_job.resumes (id, owner_profile_id, title, raw_text)
values ($1, $2, 'CV', $3)`, a.rowID(51), a.id, "the CV of "+a.name)
	e.exec(t, `insert into linear_job.jobtrace_applications (id, profile_id, job_title, job_company)
values ($1, $2, 'Engineer', 'Acme')`, a.rowID(52), a.id)
	e.exec(t, `insert into linear_job.jobtrace_credit_ledger (profile_id, delta, reason, ref_id)
values ($1, 5, 'purchase', $2)`, a.id, a.token("ledger"))
	e.exec(t, `insert into linear_job.jobtrace_imports (id, owner_profile_id, url)
values ($1, $2, 'https://jobs.example.test/1')`, a.rowID(54), a.id)
	e.exec(t, `insert into linear_job.jobtrace_email_apply_resolution_audit
  (operation_id, application_id, profile_id, resolution, note)
values ($1, $2, $3, 'confirmed_sent', $4)`, a.rowID(55), a.rowID(52), a.id, "restored for "+a.name)
	e.exec(t, `insert into linear_job.employer_organizations (id, name, slug, created_by_profile_id)
values ($1, $2, $3, $4)`, a.rowID(56), a.name+" Hiring", a.token("org"), a.id)
	e.exec(t, `insert into linear_job.jobtrace_companies (id, name, slug, ats_provider, board_token)
values ($1, $2, $3, 'manual', $3)`, a.rowID(57), a.name+" Co", a.token("company"))
	e.exec(t, `insert into linear_job.jobtrace_jobs (id, company_id, external_id, title, owner_profile_id, is_canonical)
values ($1, $2, 'clip', 'Clipped role', $3, true)`, a.rowID(58), a.rowID(57), a.id)
	e.exec(t, `insert into linear_job.jobtrace_apply_identity_attempts (profile_id, attempted_at)
values ($1, now())`, a.id)
}

func (e *erasureEnv) cleanupJobsFallback(accounts []erasureAccount) {
	for _, a := range accounts {
		for _, r := range jobsFallbackRows(a) {
			_, _ = e.pool.Exec(e.ctx, fmt.Sprintf(`delete from %s where %s = $1`, r.table, r.keyColumn), r.key)
		}
		_, _ = e.pool.Exec(e.ctx, `delete from public.profiles where id = $1`, a.id)
	}
}

// jobsProfileColumns lists, independently of jobs_fallback.go, every linear_job
// column that holds a profile id, with the ON DELETE action of its foreign key
// ("" when it has none).
func (e *erasureEnv) jobsProfileColumns(t *testing.T) map[tableColumn]string {
	t.Helper()
	rows, err := e.pool.Query(e.ctx, `
select n.nspname || '.' || c.relname, a.attname,
       coalesce((select k.confdeltype::text from pg_constraint k
                  where k.contype = 'f' and k.conrelid = c.oid and a.attnum = any(k.conkey)
                    and k.confrelid = 'public.profiles'::regclass limit 1), '')
from pg_attribute a
join pg_class c on c.oid = a.attrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'linear_job' and c.relkind in ('r', 'p') and not c.relispartition
  and a.attnum > 0 and not a.attisdropped
  and (exists (select 1 from pg_constraint k
               where k.contype = 'f' and k.conrelid = c.oid and a.attnum = any(k.conkey)
                 and k.confrelid = 'public.profiles'::regclass)
       or (a.atttypid = 'uuid'::regtype and a.attname like '%profile_id'))`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := map[tableColumn]string{}
	for rows.Next() {
		var key tableColumn
		var action string
		if err := rows.Scan(&key.table, &key.column, &action); err != nil {
			t.Fatal(err)
		}
		out[key] = action
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if len(out) < 50 {
		t.Fatalf("only %d profile columns in linear_job; the query is broken, not the schema", len(out))
	}
	return out
}

func TestJobsSchemaFallbackErasesTheJobsSchema(t *testing.T) {
	// Not parallel: no other test runs while the plan is swapped out.
	restore := jobcontract.SwapPrivacyPlanForTest(nil)
	t.Cleanup(restore)
	e := newErasureEnv(t)

	leavers, bystander := jobsFallbackAccounts()
	accounts := append(slices.Clone(leavers), bystander)
	e.cleanupJobsFallback(accounts)
	t.Cleanup(func() { e.cleanupJobsFallback(accounts) })
	for _, a := range accounts {
		e.seedJobsFallback(t, a)
	}
	before := e.snapshot(t, jobsFallbackRows(bystander))

	for _, a := range leavers {
		for attempt := 1; attempt <= 2; attempt++ {
			found, err := e.repo.AnonymizeProfile(e.ctx, a.id)
			if err != nil || !found {
				t.Fatalf("erasing %s (attempt %d): found=%v err=%v", a.name, attempt, found, err)
			}
		}
	}

	columns := e.jobsProfileColumns(t)
	for _, a := range leavers {
		// Whatever the schema says is the person's, or a link to them, is gone;
		// only a row the schema refuses to orphan still names them.
		for key, action := range columns {
			var left int
			e.scan(t, fmt.Sprintf(`select count(*) from %s where %s::text = $1`, key.table, key.column),
				[]any{a.id}, &left)
			restricted := action == "r" || action == "a"
			if left > 0 && !restricted {
				t.Errorf("%s.%s still holds %d row(s) of %s after erasure (ON DELETE %q)",
					key.table, key.column, left, a.name, action)
			}
		}
		var orgKept bool
		e.scan(t, `select exists (select 1 from linear_job.employer_organizations
where id = $1 and created_by_profile_id = $2)`, []any{a.rowID(56), a.id}, &orgKept)
		if !orgKept {
			t.Error("an employer organisation the schema restricts was not retained")
		}
		var importKept bool
		e.scan(t, `select exists (select 1 from linear_job.jobtrace_imports
where id = $1 and owner_profile_id is null)`, []any{a.rowID(54)}, &importKept)
		if !importKept {
			t.Error("an import the schema unlinks (ON DELETE SET NULL) was deleted or kept its owner")
		}
	}
	if after := e.snapshot(t, jobsFallbackRows(bystander)); after != before {
		t.Errorf("erasing two accounts changed a third account's Jobs rows\nbefore:\n%s\nafter:\n%s", before, after)
	}
}

// The equivalence check between the two builds. linear-job's plan and the
// schema fallback must classify exactly the same columns, and may disagree
// only where linear-job says why. Each departure here is a decision about
// somebody's data, so adding one is a change to this list, not a side effect.
func TestJobsPlanDepartsFromTheSchemaOnlyWhereItSaysWhy(t *testing.T) {
	requireJobsPlan(t)
	e := newErasureEnv(t)
	jobs, err := JobsPrivacyPlan()
	if err != nil {
		t.Fatal(err)
	}
	planned := jobs.ErasureRules
	fallback, err := privacy.SchemaFallback(JobsPrivacyOwner, jobcontract.JobsSchema, accountsTable).DeriveErasure(e.ctx, e.pool)
	if err != nil {
		t.Fatal(err)
	}
	actions := func(rules []privacy.ErasureRule) map[tableColumn]privacy.ErasureAction {
		out := map[tableColumn]privacy.ErasureAction{}
		for _, rule := range rules {
			key := tableColumn{rule.Table, rule.Column}
			if prior, dup := out[key]; dup && prior != rule.Action {
				t.Errorf("%s.%s is both %s and %s", rule.Table, rule.Column, prior, rule.Action)
			}
			out[key] = rule.Action
		}
		return out
	}
	byPlan, bySchema := actions(planned), actions(fallback)

	departures := map[tableColumn][2]privacy.ErasureAction{
		// Special-category data cleared in place rather than the row deleted.
		{"linear_job.jobtrace_applicant_profile", "profile_id"}: {privacy.ErasureScrub, privacy.ErasureDelete},
		// A financial ledger retained under Art. 17(3)(b).
		{"linear_job.jobtrace_credit_ledger", "profile_id"}: {privacy.ErasureRetain, privacy.ErasureDelete},
		// The person's own import job, deleted rather than unlinked.
		{"linear_job.jobtrace_imports", "owner_profile_id"}: {privacy.ErasureDelete, privacy.ErasureScrub},
		// An append-only credit audit kept with the ledger, its note cleared.
		{"linear_job.jobtrace_email_apply_resolution_audit", "profile_id"}: {privacy.ErasureScrub, privacy.ErasureDelete},
		// Retain the employer's pipeline history but clear the candidate's submitted data.
		{"linear_job.employer_application_submissions", "candidate_profile_id"}: {privacy.ErasureScrub, privacy.ErasureRetain},
	}
	var problems []string
	for key, schemaAction := range bySchema {
		planAction, ok := byPlan[key]
		if !ok {
			problems = append(problems, fmt.Sprintf("%s.%s holds a profile id and linear-job's plan does not classify it", key.table, key.column))
			continue
		}
		if planAction == schemaAction {
			if _, listed := departures[key]; listed {
				problems = append(problems, fmt.Sprintf("%s.%s now agrees with the schema (%s); drop it from departures", key.table, key.column, planAction))
			}
			continue
		}
		if want, listed := departures[key]; !listed || want != [2]privacy.ErasureAction{planAction, schemaAction} {
			problems = append(problems, fmt.Sprintf("%s.%s: plan %s, schema %s, an undeclared departure", key.table, key.column, planAction, schemaAction))
		}
	}
	for key := range byPlan {
		if _, ok := bySchema[key]; !ok {
			problems = append(problems, fmt.Sprintf("linear-job's plan classifies %s.%s, which holds no profile id in this schema", key.table, key.column))
		}
	}
	slices.Sort(problems)
	if len(problems) > 0 {
		t.Errorf("linear-job's plan and the linear_job schema disagree:\n  %s", strings.Join(problems, "\n  "))
	}
}

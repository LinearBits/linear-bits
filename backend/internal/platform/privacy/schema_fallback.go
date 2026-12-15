package privacy

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
)

// SchemaFallback is the plan for a schema whose owning module is not compiled
// into this binary.
//
// Core migrations create the linear_job schema in every database, and a
// database that once ran with Jobs keeps its rows after a rebuild without it.
// Nobody here knows those tables, so the rules are read from the catalog the
// way the core plan reads intent: each foreign key from the schema to
// public.profiles says what its row is, and the fallback does by hand what the
// key's ON DELETE action would have done.
//
//	cascade              the person's row                -> delete
//	set null / default   a link on a row that outlives    -> clear the link
//	restrict / no action somebody else's record           -> retain
//
// A uuid column named profile_id or *_profile_id with no foreign key holds a
// profile id the catalog cannot classify, so its rows are deleted.
//
// This is erasure as the schema declares it, not as the module refines it.
// For Jobs its departures from linear-job's plan all remove more: the
// applicant vault is deleted rather than cleared in place, Jobs' credit trail
// is deleted rather than retained (Jobs is not running to honour it), and a
// deleted clipped job's public duplicates are not re-parented (no search
// serves them).
//
// accounts is the schema-qualified table the profile id points at.
func SchemaFallback(owner, schema, accounts string) Plan {
	return Plan{
		Owner: owner,
		Scope: SchemaScope(schema),
		DeriveErasure: func(ctx context.Context, db Querier) ([]ErasureRule, error) {
			return schemaErasureRules(ctx, db, schema, accounts)
		},
	}
}

// schemaCatalogSQL returns, for schema $1 and account table $2: the account references (table,
// column, ON DELETE action), the profile columns without a foreign key, and
// the foreign keys between two tables of the schema (child, parent).
const schemaCatalogSQL = `
with refs as (
  select c.relname::text as tbl, a.attname::text as col, k.confdeltype::text as action
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any(k.conkey)
  where k.contype = 'f' and k.conparentid = 0
    and k.confrelid = $2::regclass and n.nspname = $1
), unlinked as (
  select c.relname::text as tbl, a.attname::text as col
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = $1 and c.relkind in ('r', 'p') and not c.relispartition
    and a.attnum > 0 and not a.attisdropped and a.atttypid = 'uuid'::regtype
    and (a.attname = 'profile_id' or a.attname like '%\_profile\_id')
    and not exists (select 1 from pg_constraint k
                    where k.contype = 'f' and k.conrelid = c.oid and a.attnum = any(k.conkey))
), edges as (
  select c.relname::text as child, p.relname::text as parent
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_class p on p.oid = k.confrelid
  join pg_namespace pn on pn.oid = p.relnamespace
  where k.contype = 'f' and k.conparentid = 0
    and n.nspname = $1 and pn.nspname = $1 and c.oid <> p.oid
)
select
  coalesce((select array_agg(tbl order by tbl, col) from refs), '{}'),
  coalesce((select array_agg(col order by tbl, col) from refs), '{}'),
  coalesce((select array_agg(action order by tbl, col) from refs), '{}'),
  coalesce((select array_agg(tbl order by tbl, col) from unlinked), '{}'),
  coalesce((select array_agg(col order by tbl, col) from unlinked), '{}'),
  coalesce((select array_agg(child order by child, parent) from edges), '{}'),
  coalesce((select array_agg(parent order by child, parent) from edges), '{}')`

// schemaCatalog is what schemaCatalogSQL reads.
type schemaCatalog struct {
	schema                            string
	refTables, refColumns, refActions []string
	unlinkedTables, unlinkedColumns   []string
	edgeChildren, edgeParents         []string
}

const (
	fallbackScrubReason = "The module that owns this schema is not compiled into this binary. The schema declares " +
		"ON DELETE SET NULL, so the row outlives the person and only the link is removed."
	fallbackRetainReason = "The module that owns this schema is not compiled into this binary. The schema restricts " +
		"deleting a profile this row references, so the row is somebody else's record."
)

// schemaErasureRules derives the rules from the catalog: links are
// cleared first, then the person's rows are deleted, referencing tables
// before the tables they reference so no ON DELETE SET NULL rewrites a row of
// theirs that is about to go anyway.
func schemaErasureRules(ctx context.Context, db Querier, schema, accounts string) ([]ErasureRule, error) {
	cat := schemaCatalog{schema: schema}
	if err := db.QueryRow(ctx, schemaCatalogSQL, schema, accounts).Scan(
		&cat.refTables, &cat.refColumns, &cat.refActions,
		&cat.unlinkedTables, &cat.unlinkedColumns,
		&cat.edgeChildren, &cat.edgeParents,
	); err != nil {
		return nil, fmt.Errorf("read the %s schema for erasure: %w", schema, err)
	}
	return cat.rules()
}

func (cat schemaCatalog) rules() ([]ErasureRule, error) {
	if len(cat.refTables) != len(cat.refColumns) || len(cat.refTables) != len(cat.refActions) ||
		len(cat.unlinkedTables) != len(cat.unlinkedColumns) || len(cat.edgeChildren) != len(cat.edgeParents) {
		return nil, fmt.Errorf("read the %s schema for erasure: mismatched catalog arrays", cat.schema)
	}
	var scrubs, deletes, retains []ErasureRule
	for i, table := range cat.refTables {
		rule := cat.rule(table, cat.refColumns[i])
		switch cat.refActions[i] {
		case "c":
			rule.Action = ErasureDelete
			deletes = append(deletes, rule)
		case "n", "d":
			rule.Action, rule.Reason = ErasureScrub, fallbackScrubReason
			if cat.refActions[i] == "d" || rule.SQL != "" {
				value := "null"
				if cat.refActions[i] == "d" {
					value = "default"
				}
				rule.SQL = fmt.Sprintf("update %s set %s = %s where %[2]s = $1",
					cat.qualified(table), pgx.Identifier{rule.Column}.Sanitize(), value)
			}
			scrubs = append(scrubs, rule)
		case "r", "a":
			rule.Action, rule.Reason, rule.SQL = ErasureRetain, fallbackRetainReason, ""
			retains = append(retains, rule)
		default:
			return nil, fmt.Errorf("%s.%s: unknown ON DELETE action %q", rule.Table, rule.Column, cat.refActions[i])
		}
	}
	for i, table := range cat.unlinkedTables {
		rule := cat.rule(table, cat.unlinkedColumns[i])
		rule.Action = ErasureDelete
		deletes = append(deletes, rule)
	}
	order := childrenFirst(cat.schema, deletes, cat.edgeChildren, cat.edgeParents)
	slices.SortStableFunc(deletes, func(a, b ErasureRule) int {
		return cmp.Or(cmp.Compare(order[a.Table], order[b.Table]), cmp.Compare(a.Column, b.Column))
	})
	return slices.Concat(scrubs, deletes, retains), nil
}

// rule names a catalog column. Plain names render through the default
// statements; anything else gets quoted SQL.
func (cat schemaCatalog) rule(table, column string) ErasureRule {
	rule := ErasureRule{Table: cat.schema + "." + table, Column: column}
	if !identifierPattern.MatchString(table) || !identifierPattern.MatchString(column) {
		rule.SQL = fmt.Sprintf("delete from %s where %s = $1", cat.qualified(table), pgx.Identifier{column}.Sanitize())
	}
	return rule
}

func (cat schemaCatalog) qualified(table string) string {
	return pgx.Identifier{cat.schema, table}.Sanitize()
}

// childrenFirst ranks the tables of deletes so a table comes before every
// table it references. A cycle is broken by name.
func childrenFirst(schema string, deletes []ErasureRule, children, parents []string) map[string]int {
	nodes := map[string]bool{}
	for _, rule := range deletes {
		nodes[strings.TrimPrefix(rule.Table, schema+".")] = true
	}
	referencedBy := map[string]map[string]bool{}
	for i, child := range children {
		parent := parents[i]
		if !nodes[child] || !nodes[parent] {
			continue
		}
		if referencedBy[parent] == nil {
			referencedBy[parent] = map[string]bool{}
		}
		referencedBy[parent][child] = true
	}
	remaining := slices.Sorted(func(yield func(string) bool) {
		for node := range nodes {
			if !yield(node) {
				return
			}
		}
	})
	order := map[string]int{}
	for len(remaining) > 0 {
		next := 0
		for i, node := range remaining {
			ready := true
			for child := range referencedBy[node] {
				if _, done := order[schema+"."+child]; !done {
					ready = false
					break
				}
			}
			if ready {
				next = i
				break
			}
		}
		order[schema+"."+remaining[next]] = len(order)
		remaining = slices.Delete(remaining, next, next+1)
	}
	return order
}

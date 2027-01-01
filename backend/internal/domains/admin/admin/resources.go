package admin

import "github.com/LinearBits/linear-bits/internal/platform/identitykit"

// fieldType drives both SQL casting and the frontend form/table renderer.
type fieldType string

const (
	ftText   fieldType = "text"
	ftInt    fieldType = "int"
	ftBool   fieldType = "bool"
	ftTime   fieldType = "timestamptz"
	ftDate   fieldType = "date"
	ftUUID   fieldType = "uuid"
	ftJSON   fieldType = "jsonb"
	ftArray  fieldType = "text[]"
	ftBigint fieldType = "bigint"
)

type resourceMutationMode string

const (
	mutationGenericSafe resourceMutationMode = "generic_safe"
	mutationDomainOnly  resourceMutationMode = "domain_only"
	mutationReadOnly    resourceMutationMode = "read_only"
)

// resourceField is one allowlisted column on an admin resource. Only columns
// declared here are ever selected, filtered, sorted, or written — the column
// name is the single source of identifier interpolation, so nothing outside
// this registry can reach the SQL layer.
type resourceField struct {
	Name     string    `json:"name"`
	Type     fieldType `json:"type"`
	Editable bool      `json:"editable"`
	Required bool      `json:"required"`
	// Enum, when set, is the closed set of allowed values (renders a select).
	Enum []string `json:"enum,omitempty"`
	// Help is an optional hint shown under the field in the form sheet.
	Help string `json:"help,omitempty"`
	// Ref is the target resource this foreign-key column points at, enabling
	// drill-through navigation from the value cell.
	Ref string `json:"ref,omitempty"`
	// Sensitive columns (tokens, PII) are masked in list/detail and only shown
	// via an audited reveal.
	Sensitive bool `json:"sensitive,omitempty"`
	// Heavy columns (large jsonb / long text) are omitted from the list
	// projection to keep payloads small; still shown in the detail/edit sheet.
	Heavy bool `json:"heavy,omitempty"`
}

// resourceDef describes one admin-managed table.
type resourceDef struct {
	Name         string               `json:"name"`  // url slug
	Label        string               `json:"label"` // human label
	Group        string               `json:"group"` // sidebar grouping
	Icon         string               `json:"icon"`  // lucide icon name
	Description  string               `json:"description,omitempty"`
	Table        string               `json:"-"` // qualified table, never sent to client
	PK           string               `json:"pk"`
	PKType       fieldType            `json:"pkType"`
	Fields       []resourceField      `json:"fields"`
	Searchable   []string             `json:"searchable"`
	DefaultSort  string               `json:"defaultSort"`
	DefaultOrder string               `json:"defaultOrder"`
	ReadOnly     bool                 `json:"readOnly"`
	MutationMode resourceMutationMode `json:"mutationMode"`
	ManagedBy    string               `json:"managedBy,omitempty"`
	// OrderTiebreak is the natural key used as the ORDER BY tiebreaker on
	// resources whose key this registry cannot express as a single PK. Offset
	// pagination is only stable when the sort is a total order: on a tied sort
	// column Postgres may order tied rows differently per query, and every page
	// (plus every request of the console's export walk) is a separate query, so
	// rows get silently skipped and duplicated. Keyed resources get this for free
	// from PK; keyless ones must declare it. Columns must be declared, non-heavy
	// fields — the outer ORDER BY runs over the pruned list projection.
	OrderTiebreak []string `json:"-"`
	// NoGlobalSearch keeps this resource out of the command palette's fan-out.
	// The palette runs one `ilike '%q%'` per resource per keystroke, and the
	// leading wildcard plus the cast() wrapper mean no index can serve it — a
	// sequential scan. That is affordable on bounded catalog tables and not on
	// append-only event tables that grow per attempt/event. Those stay fully
	// searchable through the per-resource list view, which paginates.
	NoGlobalSearch bool                            `json:"-"`
	Perm           func(*identitykit.Profile) bool `json:"-"`
	// RowFilter is a fixed, parameter-free SQL predicate ANDed into every read of
	// this resource (list, single row, reveal, palette search), for rows that sit
	// in the table but belong to a narrower boundary than the resource's own. It
	// is authored here and never built from request input.
	RowFilter string `json:"-"`
}

// rowScope is the predicate every read of the resource carries.
func (d resourceDef) rowScope() string {
	if d.RowFilter == "" {
		return "true"
	}
	return "(" + d.RowFilter + ")"
}

// hasKey reports whether the resource supports single-row keyed operations.
func (d resourceDef) hasKey() bool { return d.PK != "" }

func (d resourceDef) allowsGenericMutation() bool {
	return d.MutationMode == mutationGenericSafe && !d.ReadOnly
}

func (d resourceDef) field(name string) (resourceField, bool) {
	for _, f := range d.Fields {
		if f.Name == name {
			return f, true
		}
	}
	return resourceField{}, false
}

// --- field constructors (compact registry authoring) ---

func ro(name string, t fieldType) resourceField { return resourceField{Name: name, Type: t} }
func ed(name string, t fieldType) resourceField {
	return resourceField{Name: name, Type: t, Editable: true}
}
func req(name string, t fieldType) resourceField {
	return resourceField{Name: name, Type: t, Editable: true, Required: true}
}

func enum(name string, values ...string) resourceField {
	return resourceField{Name: name, Type: ftText, Editable: true, Enum: values}
}

// withHelp attaches a hint the form sheet renders under the field. Kept as a
// wrapper rather than a parameter on every constructor so the common
// (no-hint) call sites stay uncluttered.
func withHelp(f resourceField, help string) resourceField {
	f.Help = help
	return f
}

// --- permission predicates ---

// permAdmin is the default read predicate for the raw table explorer. It is the
// Database module's boundary, not "is a full admin" — that distinction is the
// point of the access grid: an operator can hold Content or Flags without the
// table browser that reads every column of every table.
func permAdmin(p *identitykit.Profile) bool         { return p.CanBrowseDatabase() }
func permDatabaseWrite(p *identitykit.Profile) bool { return p.CanWriteDatabase() }
func permContent(p *identitykit.Profile) bool       { return p.CanEditContent() }
func permBilling(p *identitykit.Profile) bool       { return p.CanViewBilling() }

// permFeedback is the Feedback inbox's own read grant (internal/domains/enterprise/feedback gates
// every inbox route on it). Submissions carry reporter contact details, so a
// Users grant alone must not reach them through the explorer or search.
func permFeedback(p *identitykit.Profile) bool { return p.CanManageFeedback() }

func permPlanTemplateRead(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleContent) || p.CanBrowseDatabase()
}

// Catalog plan-template writes belong to Content Studio or Database writers.
func permPlanTemplateWrite(p *identitykit.Profile) bool {
	return p.CanEditContent() || p.CanWriteDatabase()
}

// auditResourcePerm names the modules that own an audit resource outright. A
// single-resource read of the audit log is that module's own change history, so
// it is authorized by that module — the Flags console has to be able to answer
// "why was this set" without also handing its operator the raw table explorer.
// Anything absent from this map, and the unfiltered feed (which records every
// admin action there is), stays on the Database module's boundary.
var auditResourcePerm = map[string]func(*identitykit.Profile) bool{
	"feature_flags": (*identitykit.Profile).CanViewFeatureFlags,
}

func permAuditRead(resource string) func(*identitykit.Profile) bool {
	owner, ok := auditResourcePerm[resource]
	if !ok {
		return (*identitykit.Profile).CanViewAudit
	}
	return func(p *identitykit.Profile) bool { return owner(p) || p.CanViewAudit() }
}

// adminResourceList is the full registry, ordered for the sidebar. It is built
// and annotated once at init and never mutated.
var adminResourceList = annotate(buildResources())

// refTargets maps a foreign-key column name to the resource it references, so
// the explorer can render it as a clickable drill-through chip.
var refTargets = map[string]string{
	"course_id":               "courses",
	"topic_id":                "topics",
	"problem_id":              "problems",
	"region_id":               "story_regions",
	"question_id":             "quiz_questions",
	"profile_id":              "profiles",
	"owner_profile_id":        "profiles",
	"host_profile_id":         "profiles",
	"actor_profile_id":        "profiles",
	"booker_profile_id":       "profiles",
	"winner_profile_id":       "profiles",
	"suspended_by_profile_id": "profiles",
	"event_type_id":           "calendly_event_types",
	"interview_session_id":    "interview_sessions",
}

// heavyColumns are large text/jsonb columns omitted from list projections.
var heavyColumns = map[string]bool{
	"narrative": true, "raw_text": true, "code": true, "body": true,
	"svg": true, "lesson_body": true, "before": true, "after": true,
}

// sensitiveColumns are masked in list/detail and revealed only on demand.
var sensitiveColumns = map[string]bool{
	"public_token": true, "phone": true, "address": true,
}

// sensitiveResourceColumns marks columns that are only sensitive on a specific
// resource. The applicant vault is a PII store — leaving its identity columns
// browsable and searchable is the extraction oracle the audited reveal endpoint
// exists to prevent — while the same column name on an operational table
// (profiles.email) must stay usable for user administration.
var sensitiveResourceColumns = map[string]map[string]bool{
	"stripe_webhook_events": {"payload": true},
}

// annotate derives Ref / Heavy / Sensitive flags across the registry so field
// metadata stays DRY rather than being repeated on every column literal.
func annotate(list []resourceDef) []resourceDef {
	names := make(map[string]bool, len(list))
	for _, d := range list {
		names[d.Name] = true
	}
	for di := range list {
		if list[di].ReadOnly {
			list[di].MutationMode = mutationReadOnly
		} else if list[di].MutationMode == "" {
			list[di].MutationMode = mutationGenericSafe
		}
		// JSON encodes a nil slice as null; the admin explorer reads
		// searchable.length / fields.map and must always see arrays.
		if list[di].Fields == nil {
			list[di].Fields = []resourceField{}
		}
		if list[di].Searchable == nil {
			list[di].Searchable = []string{}
		}
		for fi := range list[di].Fields {
			f := &list[di].Fields[fi]
			// Never mark the primary key heavy: list projections omit heavy
			// columns, but ORDER BY / row keys still need the PK (rooms.code
			// collided with the global "code" blob column name).
			if f.Name != list[di].PK && (f.Type == ftJSON || heavyColumns[f.Name]) {
				f.Heavy = true
			}
			if sensitiveColumns[f.Name] || sensitiveResourceColumns[list[di].Name][f.Name] {
				f.Sensitive = true
			}
			if tgt, ok := refTargets[f.Name]; ok && names[tgt] {
				f.Ref = tgt
			}
		}
	}
	return list
}

var adminResourceByName = func() map[string]resourceDef {
	m := make(map[string]resourceDef, len(adminResourceList))
	for _, d := range adminResourceList {
		m[d.Name] = d
	}
	return m
}()

// noCreateResources lists tables that are view/edit/delete targets but must not
// be created through the generic form: user-owned or ingested rows that carry
// NOT NULL columns (owner ids, tokens, external ids) which the admin form does
// not — and should not — populate. They stay fully listable and editable.
var noCreateResources = map[string]bool{
	"profiles":                    true,
	"rooms":                       true,
	"interview_sessions":          true,
	"interview_participants":      true,
	"prep_plans":                  true,
	"canvases":                    true,
	"calendly_event_types":        true,
	"calendly_bookings":           true,
	"calendly_availability_rules": true,
}

// Bulk import is limited to simple catalogs with an operator-supplied primary
// key. Content items and solutions use domain validation; generated keys would
// let a retry after a lost response create duplicate rows.
var bulkImportResources = map[string]bool{
	"tags":             true,
	"games":            true,
	"achievements":     true,
	"daily_challenges": true,
}

func (d resourceDef) allowsBulkImport() bool {
	if !bulkImportResources[d.Name] || !d.allowsGenericMutation() || !d.hasKey() || noCreateResources[d.Name] {
		return false
	}
	pk, ok := d.field(d.PK)
	return ok && pk.Editable && pk.Required
}

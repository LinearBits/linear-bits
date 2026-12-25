package privacy

import (
	"fmt"
	"regexp"
	"strings"
)

// Scope confines a module's plan to what it owns, so a module that declares
// its own rules cannot reach a core table or claim a core export key.
type Scope struct {
	// Name is how errors describe the scope, such as "the linear_job schema".
	Name string
	// Table reports whether the plan may name table.
	Table func(table string) bool
	// KeyPrefix, when set, is the field name every export key equals or
	// starts with, followed by an underscore.
	KeyPrefix string
	// SelfScoped requires every statement and export to read the plan's own
	// table, which a module's hand-written SQL could otherwise leave.
	SelfScoped bool
}

var (
	identifierPattern = regexp.MustCompile(`^[a-z_][a-z0-9_]*$`)
	moduleNamePattern = regexp.MustCompile(`^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$`)
	limitPattern      = regexp.MustCompile(`(?i)\blimit\b`)
)

// SchemaScope confines a plan to the tables of one schema.
func SchemaScope(schema string) *Scope {
	pattern := regexp.MustCompile(`^` + regexp.QuoteMeta(schema) + `\.[a-z_][a-z0-9_]*$`)
	return &Scope{Name: "the " + schema + " schema", Table: pattern.MatchString, SelfScoped: true}
}

// ExtensionScope confines an extension module's plan to its own
// <schema>.ext_<module> tables (in learn or platform) and ext_<module> export keys.
func ExtensionScope(module string) (*Scope, error) {
	name := strings.TrimSpace(module)
	if !moduleNamePattern.MatchString(name) {
		return nil, fmt.Errorf("privacy: invalid extension module name %q", module)
	}
	tableBase := "ext_" + strings.ReplaceAll(name, "-", "_")
	learnNS := "learn." + tableBase
	platformNS := "platform." + tableBase
	return &Scope{
		Name: "the learn/platform " + tableBase + "* tables",
		Table: func(table string) bool {
			lower := strings.ToLower(strings.TrimSpace(table))
			return lower == learnNS || strings.HasPrefix(lower, learnNS+"_") ||
				lower == platformNS || strings.HasPrefix(lower, platformNS+"_")
		},
		KeyPrefix:  tableBase,
		SelfScoped: true,
	}, nil
}

// ExtensionOwner is the Owner an extension module's plan registers under.
func ExtensionOwner(module string) string { return "ext:" + strings.TrimSpace(module) }

// Validate checks a plan on its own: every rule says what it does and why,
// every statement and read is scoped to the profile id, and a scoped plan
// names nothing outside its scope.
func (p Plan) Validate() error {
	if strings.TrimSpace(p.Owner) == "" {
		return fmt.Errorf("privacy: a plan needs an Owner")
	}
	if p.DeriveErasure != nil && len(p.ErasureRules) > 0 {
		return fmt.Errorf("privacy: %s: a derived plan declares no ErasureRules", p.Owner)
	}
	for _, rule := range p.ErasureRules {
		if err := p.validateRule(rule); err != nil {
			return err
		}
	}
	for _, q := range p.ExportQueries {
		if err := p.validateExport(q); err != nil {
			return err
		}
	}
	for table, reason := range p.ExportExempt {
		if p.Scope != nil && !p.Scope.Table(table) {
			return fmt.Errorf("privacy: %s: export exemption %q is outside %s", p.Owner, table, p.Scope.Name)
		}
		if strings.TrimSpace(reason) == "" {
			return fmt.Errorf("privacy: %s: export exemption on %s needs a reason", p.Owner, table)
		}
	}
	return nil
}

func (p Plan) validateRule(rule ErasureRule) error {
	where := rule.Table + "." + rule.Column
	if p.Scope != nil && (!p.Scope.Table(rule.Table) || !identifierPattern.MatchString(rule.Column)) {
		return fmt.Errorf("privacy: %s: erasure rule %s is outside %s", p.Owner, where, p.Scope.Name)
	}
	if strings.TrimSpace(rule.Table) == "" || strings.TrimSpace(rule.Column) == "" {
		return fmt.Errorf("privacy: %s: erasure rule %q needs a Table and a Column", p.Owner, where)
	}
	switch rule.Action {
	case ErasureDelete:
	case ErasureScrub, ErasureRetain:
		if strings.TrimSpace(rule.Reason) == "" {
			return fmt.Errorf("privacy: %s: %s rule on %s needs a Reason", p.Owner, rule.Action, where)
		}
	default:
		return fmt.Errorf("privacy: %s: rule on %s has invalid action %q", p.Owner, where, rule.Action)
	}
	stmt := rule.Statement()
	if rule.Action != ErasureRetain && !strings.Contains(stmt, "$1") {
		return fmt.Errorf("privacy: %s: rule on %s must be scoped to the profile id ($1)", p.Owner, where)
	}
	if p.Scope != nil && p.Scope.SelfScoped && rule.Action != ErasureRetain && !strings.Contains(stmt, rule.Table) {
		return fmt.Errorf("privacy: %s: rule on %s must be scoped to the profile id in its own table", p.Owner, where)
	}
	return nil
}

func (p Plan) validateExport(q ExportQuery) error {
	switch {
	case strings.TrimSpace(q.Key) == "":
		return fmt.Errorf("privacy: %s: export of %s has no key", p.Owner, q.Table)
	case !strings.Contains(q.SQL, "$1"):
		return fmt.Errorf("privacy: %s: export %q must scope to the profile id ($1)", p.Owner, q.Key)
	case p.Scope == nil:
		return nil
	case !p.Scope.Table(q.Table):
		return fmt.Errorf("privacy: %s: export %q reads %q outside %s", p.Owner, q.Key, q.Table, p.Scope.Name)
	case p.Scope.KeyPrefix != "" && q.Key != p.Scope.KeyPrefix && !strings.HasPrefix(q.Key, p.Scope.KeyPrefix+"_"):
		return fmt.Errorf("privacy: %s: export key %q must be %q or start with %q", p.Owner, q.Key, p.Scope.KeyPrefix, p.Scope.KeyPrefix+"_")
	case limitPattern.MatchString(q.SQL):
		return fmt.Errorf("privacy: %s: export %q must not LIMIT rows", p.Owner, q.Key)
	case p.Scope.SelfScoped && !strings.Contains(strings.ToLower(q.SQL), strings.ToLower(q.Table)):
		return fmt.Errorf("privacy: %s: export %q SQL must read %s", p.Owner, q.Key, q.Table)
	}
	return nil
}

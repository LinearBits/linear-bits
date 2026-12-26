package migrate

import (
	"regexp"
	"sort"
	"strings"
)

// ERPBaselineVersion is the unified enterprise ERP schema baseline in the
// linear-pad modular migration tree (erp schema).
const ERPBaselineVersion = "erp/001_erp_schema"

// ERPVersions returns the ERP's share of versions in apply order: all versions
// under the erp/ module directory.
func ERPVersions(versions []string) []string {
	var out []string
	for _, version := range versions {
		mod, _ := cutModule(version)
		if mod == "erp" {
			out = append(out, version)
		}
	}
	return out
}

var (
	baselineSchema   = regexp.MustCompile(`(?m)^CREATE SCHEMA IF NOT EXISTS ([a-z_]+);$`)
	baselineRelation = regexp.MustCompile(`(?m)^CREATE (?:UNLOGGED )?(?:TABLE|SEQUENCE|VIEW|MATERIALIZED VIEW) (?:IF NOT EXISTS )?(?:[a-z_]+\.)?([a-z0-9_]+)\b`)
	baselineFunction = regexp.MustCompile(`(?m)^CREATE (?:OR REPLACE )?(?:FUNCTION|PROCEDURE) (?:[a-z_]+\.)?([a-z0-9_]+)\(`)
	baselineType     = regexp.MustCompile(`(?m)^CREATE (?:TYPE|DOMAIN) (?:[a-z_]+\.)?([a-z0-9_]+)\b`)
)

// erpObjects are the object names declared in the ERP baseline migration.
type erpObjects struct {
	schemas, relations, functions, types []string
	qualifier                            *regexp.Regexp
}

func parseERPObjects(body []byte) erpObjects {
	collect := func(re *regexp.Regexp, seed ...string) []string {
		seen := map[string]bool{}
		for _, s := range seed {
			seen[s] = true
		}
		for _, m := range re.FindAllSubmatch(body, -1) {
			seen[string(m[1])] = true
		}
		out := make([]string, 0, len(seen))
		for s := range seen {
			out = append(out, s)
		}
		sort.Strings(out)
		return out
	}
	objs := erpObjects{
		schemas:   collect(baselineSchema, "public", "erp"),
		relations: collect(baselineRelation),
		functions: collect(baselineFunction),
		types:     collect(baselineType),
	}
	objs.qualifier = regexp.MustCompile(`\b(?:` + strings.Join(objs.schemas, "|") + `)\.`)
	return objs
}

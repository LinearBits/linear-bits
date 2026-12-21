package pgkit

import (
	"fmt"
	"strings"
)

// SafeFragment marks a SQL fragment whose dynamic identifiers and structure
// have been constructed through trusted pgkit builders rather than raw string
// interpolation (inspired by Supabase's pg-meta SafeSqlFragment brand).
type SafeFragment struct {
	sql string
}

// SQL returns the underlying SQL text for execution via pgx.
func (f SafeFragment) SQL() string {
	return f.sql
}

// LiteralSQL wraps a compile-time constant SQL snippet.
// Only pass hardcoded string literals — never user input or concatenated strings.
func LiteralSQL(constant string) SafeFragment {
	return SafeFragment{sql: constant}
}

// Ident validates and double-quote escapes a single PostgreSQL identifier.
// Rejects empty identifiers and embedded NUL bytes.
func Ident(name string) (SafeFragment, error) {
	if name == "" || strings.ContainsRune(name, '\x00') {
		return SafeFragment{}, fmt.Errorf("pgkit: invalid SQL identifier %q", name)
	}
	return SafeFragment{sql: `"` + strings.ReplaceAll(name, `"`, `""`) + `"`}, nil
}

// QualifiedIdent validates and quotes a schema.table identifier pair.
func QualifiedIdent(schema, table string) (SafeFragment, error) {
	s, err := Ident(schema)
	if err != nil {
		return SafeFragment{}, err
	}
	t, err := Ident(table)
	if err != nil {
		return SafeFragment{}, err
	}
	return SafeFragment{sql: s.sql + "." + t.sql}, nil
}

// QuoteTableRef validates and quotes either `table` or `schema.table`.
func QuoteTableRef(ref string) (SafeFragment, error) {
	if parts := strings.Split(strings.TrimSpace(ref), "."); len(parts) > 0 {
		for i := range parts {
			parts[i] = strings.TrimSpace(parts[i])
		}
		switch len(parts) {
		case 1:
			return Ident(parts[0])
		case 2:
			return QualifiedIdent(parts[0], parts[1])
		}
	}
	return SafeFragment{}, fmt.Errorf("pgkit: invalid table reference %q", ref)
}

// EscapeLike escapes PostgreSQL LIKE wildcards (\, %, _) for ESCAPE '\'.
func EscapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// JoinFragments concatenates SafeFragment pieces using separator.
func JoinFragments(parts []SafeFragment, sep string) SafeFragment {
	if len(parts) == 0 {
		return SafeFragment{}
	}
	var b strings.Builder
	for i, part := range parts {
		if i > 0 {
			b.WriteString(sep)
		}
		b.WriteString(part.sql)
	}
	return SafeFragment{sql: b.String()}
}

// FormatSQL safely interpolates only SafeFragment arguments into a literal SQL format string.
func FormatSQL(format string, args ...SafeFragment) SafeFragment {
	raw := make([]any, len(args))
	for i, arg := range args {
		raw[i] = arg.sql
	}
	return SafeFragment{sql: fmt.Sprintf(format, raw...)}
}

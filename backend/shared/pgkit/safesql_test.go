package pgkit

import "testing"

func TestSafeSQLIdentifiersAndFragments(t *testing.T) {
	tbl, err := QualifiedIdent("linear_job", `user"jobs`)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got, want := tbl.SQL(), `"linear_job"."user""jobs"`; got != want {
		t.Fatalf("QualifiedIdent() = %q, want %q", got, want)
	}

	colA, err := Ident("id")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	colB, err := Ident("title")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	q := FormatSQL("SELECT %s FROM %s WHERE deleted_at IS NULL", JoinFragments([]SafeFragment{colA, colB}, ", "), tbl)
	if got, want := q.SQL(), `SELECT "id", "title" FROM "linear_job"."user""jobs" WHERE deleted_at IS NULL`; got != want {
		t.Fatalf("FormatSQL() = %q, want %q", got, want)
	}

	if _, err := Ident(""); err == nil {
		t.Fatal("expected error for empty identifier")
	}
	if _, err := Ident("bad\x00ident"); err == nil {
		t.Fatal("expected error for NUL byte in identifier")
	}

	unqual, err := QuoteTableRef("invoices")
	if err != nil || unqual.SQL() != `"invoices"` {
		t.Fatalf("QuoteTableRef(invoices) = (%q, %v)", unqual.SQL(), err)
	}
	qual, err := QuoteTableRef("finance.invoices")
	if err != nil || qual.SQL() != `"finance"."invoices"` {
		t.Fatalf("QuoteTableRef(finance.invoices) = (%q, %v)", qual.SQL(), err)
	}
	if _, err := QuoteTableRef("a.b.c"); err == nil {
		t.Fatal("expected error for 3-part table ref")
	}
}

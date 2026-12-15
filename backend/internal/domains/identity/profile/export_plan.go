package profile

// What a portability request actually returns.
//
// The export used to be four blocks — account, billing, settings, support — plus
// two learn tables, while the account demonstrably held dozens. Someone
// exercising Art. 20 got their progress and their bookmarks and none of their
// résumé, code, notes, credentials, reviews or calendar. Every table a plan
// classifies as ErasureDelete is that person's own data by definition, so it is
// either exported by an ExportQuery or listed in an ExportExempt with a reason;
// export_plan_test.go holds the registered plans to that promise, so a new
// table cannot be erasable-but-unexportable by accident.
//
// Every query is scoped to the account. A portability export must include every
// owned row; a fixed LIMIT silently turns a successful download into a partial one.

// Package company serves the public marketing / company site surface: a
// read-only overview of the mission and services, plus a best-effort contact /
// lead capture endpoint. It shares the same HTTP stack, CORS, rate limiting,
// and session middleware as every other module — the marketing site is a
// first-class client of the same backend, not a bolt-on.
package company

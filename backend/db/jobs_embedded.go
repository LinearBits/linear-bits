//go:build jobs_embedded && !no_jobs

package db

import "github.com/LinearBits/linear-job/db/seeds"

var JobtraceSeedSQL = seeds.Companies

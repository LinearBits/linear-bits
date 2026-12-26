package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureLearningRules = []privacy.ErasureRule{
	{Table: "identity.terms_acceptances", Column: "profile_id", Action: privacy.ErasureDelete},
}

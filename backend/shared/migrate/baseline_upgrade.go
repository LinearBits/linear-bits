package migrate

// The modular release split four baselines. Accept only the exact deployed
// and replacement digests. Forward migrations apply the structural changes
// to existing databases without rewriting the original ledger entries.
func matchesBaseline(version, recorded, current string) bool {
	if recorded == current {
		return true
	}
	switch version {
	case "billing/001_billing_schema":
		return recorded == "2be0e26110b46a29c5843670cbc909aecbab6810c144fa622837ff6a8f7e54f5" && current == "76d347c034411ea5451914d63ab1cb2a7ceb9d782f964762a7e45a9b9a04c422"
	case "learn/001_learn_schema":
		return recorded == "12b05eef6fd734f2785b39479c3d1cc5f3c268679df3f4bb0c1f7df5d8da3fb4" && current == "1eda495cbec472fe26f5ba0fa11e33e4a100b253019d5b5d501f10f8f51fde4e"
	case "erp/001_erp_schema":
		return recorded == "05d1bcc8be1848f6540b13e1e43cbaff3c7bc1698c0a994c2b229835d906a546" && current == "508f2eacdbe201ccd6168fd870baebd62777e909745624fe438d1199bce23618"
	case "jobs/001_jobs_schema":
		return recorded == "58776ad306397dd9d6f39f197a3e2f13f9ded3134445f841db4f1a939f3bb2ec" && current == "60e30cd5efc4c673e5902f1a50845e88ab33346af7676f377f86c11d43d122fb"
	default:
		return false
	}
}

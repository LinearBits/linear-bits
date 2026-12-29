package admin

type siteConfigBlock struct {
	public   func(map[string]any) map[string]any
	validate func(any) error
}

var siteConfigBlocks = map[string]siteConfigBlock{}

// RegisterSiteConfigBlock mounts an optional product's operator settings at startup.
func RegisterSiteConfigBlock(key string, public func(map[string]any) map[string]any, validate func(any) error) {
	siteConfigBlocks[key] = siteConfigBlock{public: public, validate: validate}
}

package mail

import (
	netmail "net/mail"
	"strings"
)

// InboundMailDomains keeps earlier addresses receiving replies after the sender transition.
func (s *Service) InboundMailDomains() []string {
	preferred := s.ApplyMailDomain()
	if preferred == "" {
		return nil
	}
	domains := []string{preferred}
	legacy := ""
	if preferred == DefaultCareersMailDomain {
		legacy = "apply.linearbits.com"
	}
	if s != nil && s.cfg.CareersMailDomain == "" && strings.EqualFold(s.cfg.ApplyMailDomain, preferred) {
		if suffix, ok := strings.CutPrefix(preferred, "careers."); ok {
			legacy = "apply." + suffix
		}
	}
	if s != nil && strings.TrimSpace(s.cfg.ApplyMailDomain) != "" && !strings.EqualFold(strings.TrimSpace(s.cfg.ApplyMailDomain), preferred) {
		legacy = strings.ToLower(strings.TrimSpace(s.cfg.ApplyMailDomain))
	}
	if legacy != "" && legacy != preferred {
		domains = append(domains, legacy)
	}
	return domains
}

func IsLegacyApplyAddress(value string) bool {
	address, err := netmail.ParseAddress(strings.TrimSpace(value))
	if err != nil {
		return false
	}
	_, domain, ok := strings.Cut(strings.ToLower(address.Address), "@")
	return ok && strings.HasPrefix(domain, "apply.")
}

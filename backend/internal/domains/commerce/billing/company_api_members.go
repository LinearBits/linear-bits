package billing

import (
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

func (c *CompanyPlans) handleInvite(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	var body struct {
		Emails []string `json:"emails"`
		Role   string   `json:"role"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	role := textutil.FirstNonEmpty(strings.ToLower(strings.TrimSpace(body.Role)), companyMember)
	if role != companyMember && role != companyAdmin {
		writeCompanyErr(w, ErrCompanyRole, "could not send invitations")
		return
	}
	invited, err := c.Invite(r.Context(), company, p, role, body.Emails)
	if err != nil {
		writeCompanyErr(w, err, "could not send invitations")
		return
	}
	if invited == nil {
		invited = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, invitedView{Invited: invited})
}

// pathID reads the {id} of the route, writing the refusal when it is not one.
func pathID(w http.ResponseWriter, r *http.Request, missing error) (string, bool) {
	id := strings.TrimSpace(r.PathValue("id"))
	if _, ok := database.ResourceUUID(id); !ok {
		writeCompanyErr(w, missing, "not found")
		return "", false
	}
	return id, true
}

func (c *CompanyPlans) handleResendInvitation(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyInviteNotFound)
	if !ok {
		return
	}
	if err := c.ResendInvitation(r.Context(), company, p, id); err != nil {
		writeCompanyErr(w, err, "could not send the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

func (c *CompanyPlans) handleRevokeInvitation(w http.ResponseWriter, r *http.Request) {
	_, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyInviteNotFound)
	if !ok {
		return
	}
	if err := c.store.RevokeInvitation(r.Context(), company.ID, id); err != nil {
		writeCompanyErr(w, err, "could not cancel the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

func (c *CompanyPlans) handleUpdateMember(w http.ResponseWriter, r *http.Request) {
	_, company, me := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyMemberNotFound)
	if !ok {
		return
	}
	var body struct {
		Role    *string `json:"role"`
		HasSeat *bool   `json:"has_seat"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Role != nil {
		normalized := strings.ToLower(strings.TrimSpace(*body.Role))
		body.Role = &normalized
		switch normalized {
		case companyMember, companyAdmin:
		case companyOwner:
			if me.Role != companyOwner {
				writeCompanyErr(w, ErrCompanyOwnerOnly, "could not change this person")
				return
			}
		default:
			writeCompanyErr(w, ErrCompanyRole, "could not change this person")
			return
		}
	}
	if err := c.store.UpdateMemberAs(r.Context(), company.ID, id, me.Role, MemberChange{Role: body.Role, HasSeat: body.HasSeat}); err != nil {
		writeCompanyErr(w, err, "could not change this person")
		return
	}
	if body.HasSeat != nil && *body.HasSeat {
		c.memberJoined(r.Context(), company, id)
	} else {
		c.billing.invalidateProfileAccess(id)
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

// handleRemoveMember takes someone out of the company. A member may take
// themselves out; anyone else needs a manager.
func (c *CompanyPlans) handleRemoveMember(w http.ResponseWriter, r *http.Request) {
	p, company, me := c.member(w, r, false)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyMemberNotFound)
	if !ok {
		return
	}
	if !strings.EqualFold(id, p.ID) && !me.manages() {
		writeCompanyErr(w, ErrCompanyForbidden, "could not remove this person")
		return
	}
	if err := c.store.RemoveMemberAs(r.Context(), company.ID, id, me.Role, strings.EqualFold(id, p.ID)); err != nil {
		writeCompanyErr(w, err, "could not remove this person")
		return
	}
	c.billing.invalidateProfileAccess(id)
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

type invitationTokenBody struct {
	Token string `json:"token"`
}

// handlePreviewInvitation names the company before asking anyone to sign in.
func (c *CompanyPlans) handlePreviewInvitation(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var body invitationTokenBody
	if err := decodeJSONBody(r, &body); err != nil || strings.TrimSpace(body.Token) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	company, err := c.store.InvitationCompany(r.Context(), hashInvitationToken(body.Token))
	if err != nil {
		writeCompanyErr(w, err, "could not read this invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, invitationView{CompanyName: company.Name})
}

func (c *CompanyPlans) handleAcceptInvitation(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body invitationTokenBody
	if err := decodeJSONBody(r, &body); err != nil || strings.TrimSpace(body.Token) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	hash := hashInvitationToken(body.Token)
	company, err := c.store.AcceptInvitation(r.Context(), hash, p.ID)
	if err != nil {
		writeCompanyErr(w, err, "could not accept this invitation")
		return
	}
	c.memberJoined(r.Context(), company, p.ID)
	httputil.WriteJSON(w, http.StatusOK, invitationView{CompanyName: company.Name})
}

package app

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// erpReadSteps tells the assistant how to find and count ERP records. A sorted
// or searched list_erp_records reply gives the size of the page as its total.
const erpReadSteps = `{{if workspace}}Use my workspace {{workspace}} from list_erp_workspaces.{{else}}Use list_erp_workspaces to find my workspace. If I have more than one workspace or company, ask me which one.{{end}}
See which record types I can read with list_erp_entities, and check field names and statuses with describe_erp_entity before you filter. Read records with list_erp_records. For a date range, filter with $gte and $lt.
A page holds at most 50 records, and when you sort or search, the total counts only that page. Keep reading pages until one is empty, and tell me if you stop early.
If a record holds only an ID, look up the name. If a record type is off or closed to my role, say so and go on with the rest. Never add up amounts in different currencies.
`

func (h platformMCP) erpPrompts(p *identitykit.Profile) []mcp.PromptTemplate {
	reads := []string{"list_erp_workspaces", "list_erp_entities", "describe_erp_entity", "list_erp_records"}
	workspace := mcp.TemplateArgument{
		Name: "workspace", Description: "ERP workspace name. Leave empty if you have one.",
		Complete: func(ctx context.Context, value string) ([]string, error) {
			names := []string{}
			if h.erp == nil || !mcpSignedInProfile(p) || p.EmailVerifiedAt == nil {
				return names, nil
			}
			rows, err := h.erp.MemberWorkspaces(ctx, p.ID, p.Email)
			if err != nil {
				return names, nil //nolint:nilerr // no suggestions beats a failed completion
			}
			query := strings.ToLower(strings.TrimSpace(value))
			for _, ws := range rows {
				if strings.Contains(strings.ToLower(ws.TenantName), query) {
					names = append(names, ws.TenantName)
				}
			}
			return names, nil
		},
	}

	return []mcp.PromptTemplate{
		{
			Name: "daily_business_check", Title: "Check my business today",
			Description: "Sales, orders, invoices, stock and tickets for one day, with what to do first.",
			Requires:    reads,
			Arguments: []mcp.TemplateArgument{
				{Name: "day", Description: "Day to check.", Default: "today", Values: []string{"today", "yesterday"}},
				workspace,
			},
			Text: `Give me a daily check of my business. Day: {{day}}. State the exact date you used.
` + erpReadSteps + `Cover these in order, with a count and an amount where it applies:
1. Completed sales that day, next to the same weekday one week earlier.
2. Sales orders still waiting to be confirmed or delivered.
3. Customer invoices due that day, and older ones with a balance left.
4. Products at or below their reorder level.
5. Purchase orders past their expected date.
6. Open support tickets, most urgent first.
Show at most five records per line. Finish with the three things to do first, and why.`,
		},
		{
			Name: "overdue_invoices", Title: "Chase overdue invoices",
			Description: "List late customer invoices and draft a reminder for each customer.",
			Requires:    reads,
			Arguments: []mcp.TemplateArgument{
				{Name: "daysLate", Description: "Smallest number of days past due.", Default: "1", Values: []string{"1", "7", "30", "60", "90"}},
				{Name: "tone", Description: "Tone of the reminders.", Default: "friendly", Values: []string{"friendly", "neutral", "firm", "final notice"}},
				{Name: "customer", Description: "Only this customer."},
				workspace,
			},
			Text: `Find customer invoices that are past due. Days late, at least: {{daysLate}}. {{if customer}}Only this customer: {{customer}}.{{end}}
` + erpReadSteps + `Count invoices of type "sales" that are sent, partly paid or overdue and still have a balance. Leave out supplier bills, credit notes, drafts and voided invoices. Work out days late from the due date, not from the status.
Show a table with customer, invoice number, due date, days late, balance and currency, most days late first. Then give the total per currency.
Draft one reminder per customer for the five customers with the oldest debt. Tone: {{tone}}. List that customer's invoices with balance and due date, and ask when they will pay.
Do not add fees, legal warnings or payment links unless I give them to you. These are drafts for me to send. Do not change any invoice.`,
		},
		{
			Name: "low_stock_reorder", Title: "List low stock to reorder",
			Description: "Find items at or below their reorder level and group what to order by supplier.",
			Requires:    reads,
			Arguments: []mcp.TemplateArgument{
				{Name: "warehouse", Description: "Only this warehouse."},
				{Name: "supplier", Description: "Only this supplier."},
				workspace,
			},
			Text: `List what is running low and what to reorder. {{if warehouse}}Only this warehouse: {{warehouse}}.{{end}} {{if supplier}}Only this supplier: {{supplier}}.{{end}}
` + erpReadSteps + `Compare the available stock of each active, stock-tracked product or variant with its reorder level. If a warehouse has its own level for the item, use that one.
Look at open purchase orders and show what is already on the way.
Show a table grouped by supplier: product, SKU, available, reorder level, on order and suggested quantity. Suggest the product's own reorder quantity when it has one. If it has none, suggest only what brings it back to the reorder level, and say so.
List items with no reorder level apart from the rest. Do not guess a level for them.
This is a list for me to check. Do not create purchase orders.`,
		},
		{
			Name: "month_end_checklist", Title: "Work through month-end",
			Description: "Check what is still open before you close a month, in the order to fix it.",
			Requires:    reads,
			Arguments: []mcp.TemplateArgument{
				{Name: "month", Description: "Month to check, such as November 2026.", Default: "last month", Values: []string{"last month", "this month"}},
				workspace,
			},
			Text: `Walk me through month-end. Month: {{month}}. State the exact first and last day you used.
` + erpReadSteps + `Mark each item as done, needs work or cannot see:
1. The fiscal period for the month: open, closed or locked.
2. Journal entries still in draft.
3. Customer invoices in draft, and unpaid ones.
4. Supplier bills in draft, and unpaid ones. These are invoices of type "purchase".
5. Expenses waiting for approval.
6. Payments still pending.
7. A signed-off bank statement for each bank account.
8. Stock counts and stock adjustments not finished.
9. Tax returns due.
For each item that needs work, give the count and the three largest records. Finish with the order to fix them in, and mark what my accountant should decide.
Do not post, close or lock anything.`,
		},
		{
			Name: "customer_call_brief", Title: "Prepare for a customer call",
			Description: "One screen on a customer: recent orders, what they owe and open problems.",
			Requires:    append([]string{"search_erp", "get_erp_record"}, reads...),
			Arguments: []mcp.TemplateArgument{
				{Name: "customer", Description: "Customer name, email or code.", Required: true},
				{
					Name: "purpose", Description: "Reason for the call.",
					Values: []string{"late payment", "new order", "complaint", "renewal", "check in"},
				},
				workspace,
			},
			Text: `Prepare me for a call with this customer: {{customer}}. {{if purpose}}Reason for the call: {{purpose}}.{{end}}
` + erpReadSteps + `Find the customer with search_erp and read the record with get_erp_record. If more than one matches, ask me which.
Then look for records linked to that customer: open quotations and sales orders, the last five invoices and any balance left, recent sales and returns, and open tickets.
Give me a brief that fits on one screen: who they are and how to reach them, what they bought lately, what they owe and since when, open problems, and three points for the call. Put a date on each fact.
Leave out personal details I do not need for the call.`,
		},
	}
}

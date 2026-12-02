# Implementation roadmap

Each phase links to the scope from section 38 of the [master specification](MASTER_SPECIFICATION.md), the numbered requirements it implements and the checks needed before dependent work begins. The acceptance checks describe future verification.

## Business review before each phase

1. Read the phase guide, relevant master sections, [prior decisions](DECISIONS.md) and [current handoff](../PROGRESS.md). Briefly state what ASH has already settled.
2. Interview the user in plain business language. Start with one real branch example. Ask who acts, what they record, and what the next employee or customer should see. Test an exception that could change the design. Ask up to five essential questions per round and use the answers to target follow-ups.
3. Compare the example with the approved requirements. If an answer conflicts with an existing rule, identify the specific conflict and ask whether ASH intends to change the rule. Defer questions that affect only later phases to [open questions](OPEN_QUESTIONS.md).
4. Summarize the agreed workflow, the exception and an observable acceptance example. Ask the user to confirm or correct that summary before starting phase work. A previously confirmed review carries forward across agent handoffs unless the scope or relevant requirements change.
5. In the phase guide, record the review date, confirmed outcome, requirement references, acceptance example and outstanding items. Link approved changes in the decision record and update the handoff with the next action. If interrupted, record the last unanswered question so the next agent can continue the conversation.

| Phase | Requirements (master sections) |
|---|---|
| [0 — Technical discovery](phases/00-technical-discovery.md) | 2–6, 9–10, 24, 29–31, 33, 36, 38–42 |
| [1 — Project foundation](phases/01-project-foundation.md) | 3–5, 30, 32, 34–36 |
| [2 — Authentication and authorization](phases/02-authentication-and-authorization.md) | 6, 28–31, 34 |
| [3 — Product and inventory foundation](phases/03-product-and-inventory.md) | 7–10, 13, 28–31, 33–35 |
| [4 — Purchasing and suppliers](phases/04-purchasing-and-suppliers.md) | 8–13, 24, 28–31 |
| [5 — Financial foundation and POS](phases/05-financial-foundation-and-pos.md) | 8–10, 13–16, 24, 28–31, 33–35 |
| [6 — Customer and maintenance management](phases/06-customer-and-maintenance.md) | 14, 16–22, 24, 27–31 |
| [7 — Returns, custody and commissions](phases/07-returns-custody-and-commissions.md) | 20–25, 28–31, 34 |
| [8 — Reports and notifications](phases/08-reports-and-notifications.md) | 16, 24–28, 32, 34–35 |
| [9 — Production readiness](phases/09-production-readiness.md) | 30–36, 38–41 |

Opening balances, stock valuation, custody and printed receipts must be checked against the relevant [financial rules](FINANCIAL_RULES.md), [inventory rules](INVENTORY_RULES.md) and [open decisions](OPEN_QUESTIONS.md).

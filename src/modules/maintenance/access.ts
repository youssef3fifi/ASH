/** Who may open the customer list (same as ash_private.can_read_customers). */
export const customerReadCodes = [
  "customers.manage",
  "sales.checkout",
  "sales.read_others",
  "repairs.read_all",
  "repairs.intake",
];

/** Who may see what customers owe (same as ash_private.customer_debts). */
export const debtReadCodes = [
  "finance.collect",
  "finance.manage",
  "repairs.bill",
];

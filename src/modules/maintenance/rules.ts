// Repair rules the screens show before the employee presses save. The
// database enforces each of them again; these only keep the buttons and
// numbers honest.

export type JobKind = "workshop" | "home";

export const workshopStatuses = [
  "received",
  "under_repair",
  "repaired",
  "delivered",
  "not_repaired",
  "cancelled",
] as const;
export const homeStatuses = [
  "booked",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type JobStatus =
  (typeof workshopStatuses)[number] | (typeof homeStatuses)[number];

const transitions: Record<JobKind, Record<string, JobStatus[]>> = {
  workshop: {
    // «قيد الصيانة» starts on its own when someone works on the job, so the
    // only forward step offered here is «تم الإصلاح».
    received: ["repaired", "not_repaired", "cancelled"],
    under_repair: ["repaired", "not_repaired", "cancelled"],
    repaired: ["under_repair"],
    not_repaired: ["under_repair"],
  },
  home: {
    booked: ["in_progress", "cancelled"],
    in_progress: ["cancelled"],
  },
};

/** Statuses offered as buttons; the database also allows received -> under_repair. */
export function nextStatuses(kind: JobKind, status: string): JobStatus[] {
  return transitions[kind][status] ?? [];
}

/** Cancelling and «لم يتم الإصلاح» need a reason. */
export function statusNeedsReason(status: string) {
  return status === "cancelled" || status === "not_repaired";
}

/** Who may cancel: whoever takes jobs in or assigns them, never a technician alone. */
export function canCancel(permissions: Set<string>) {
  return permissions.has("repairs.intake") || permissions.has("repairs.assign");
}

/** The cashier may bill when the work is over (or the visit is on). */
export function readyToBill(kind: JobKind, status: string) {
  return kind === "workshop"
    ? status === "repaired" || status === "not_repaired"
    : status === "booked" || status === "in_progress";
}

export function isOpen(kind: JobKind, status: string) {
  return kind === "workshop"
    ? ["received", "under_repair", "repaired", "not_repaired"].includes(status)
    : ["booked", "in_progress"].includes(status);
}

/** A price above what the customer was told needs their agreement and a note. */
export function needsCustomerApproval(
  newPrice: number,
  quoted: number | null | undefined,
) {
  return quoted !== null && quoted !== undefined && newPrice > Number(quoted);
}

const toPiastres = (value: number) => Math.round(value * 100);

export type BillInput = {
  /** Amount of each product line. */
  products: number[];
  /** Inspection + labor + consumed parts, before the discount. */
  repairGross: number;
  discount: number;
  /** Deposits already taken, net of refunds. They pay the repair part only. */
  deposits: number;
  payments: { method: string; amount: number }[];
};

export type BillPreview = {
  productsTotal: number;
  repairTotal: number;
  total: number;
  dueNow: number;
  change: number;
  balance: number;
  problem?:
    | "discount_exceeds_amount"
    | "deposit_exceeds_total"
    | "overpaid"
    | "products_not_paid"
    | "invalid_payment";
};

/**
 * The repair invoice the database will write: products must be paid in full,
 * deposits reduce the repair part, only cash gives change, and whatever is left
 * is repair debt.
 */
export function previewBill(input: BillInput): BillPreview {
  const products = input.products.reduce(
    (sum, value) => sum + toPiastres(value),
    0,
  );
  const gross = toPiastres(input.repairGross);
  const discount = toPiastres(input.discount);
  const deposits = toPiastres(input.deposits);
  const repair = Math.max(gross - discount, 0);
  const due = products + repair - deposits;
  let cash = 0;
  let others = 0;
  const seen = new Set<string>();
  let problem: BillPreview["problem"];
  for (const payment of input.payments) {
    if (payment.amount === 0) continue;
    if (seen.has(payment.method) || payment.amount < 0)
      problem ??= "invalid_payment";
    seen.add(payment.method);
    if (payment.method === "cash") cash = toPiastres(payment.amount);
    else others += toPiastres(payment.amount);
  }
  const change = Math.max(cash + others - due, 0);
  const paid = cash + others - change;
  if (discount > gross) problem ??= "discount_exceeds_amount";
  else if (deposits > repair) problem ??= "deposit_exceeds_total";
  else if (others > due || (cash > 0 && cash - change === 0))
    problem ??= "overpaid";
  else if (paid < products) problem ??= "products_not_paid";
  return {
    productsTotal: products / 100,
    repairTotal: repair / 100,
    total: (products + repair) / 100,
    dueNow: Math.max(due, 0) / 100,
    change: change / 100,
    balance: Math.max(due - paid, 0) / 100,
    problem,
  };
}

/** A part's quantities never add up to more than was issued. */
export function partOverIssued(part: {
  quantity_issued: number;
  consumed: number;
  returned: number;
  return_pending: number;
  damaged: number;
  missing: number;
}) {
  const used =
    toPiastres(part.consumed) +
    toPiastres(part.returned) +
    toPiastres(part.return_pending) +
    toPiastres(part.damaged) +
    toPiastres(part.missing);
  return used > toPiastres(part.quantity_issued);
}

/** What is still in the technician's hands for one part. */
export function partInHand(part: {
  quantity_issued: number;
  consumed: number;
  returned: number;
  return_pending: number;
  damaged: number;
  missing: number;
}) {
  return (
    (toPiastres(part.quantity_issued) -
      toPiastres(part.consumed) -
      toPiastres(part.returned) -
      toPiastres(part.return_pending) -
      toPiastres(part.damaged) -
      toPiastres(part.missing)) /
    100
  );
}

/** Two customers with the same phone are allowed; the screen warns. */
export function samePhone(a: string, b: string) {
  const digits = (value: string) => value.replace(/\D/g, "");
  return digits(a) !== "" && digits(a) === digits(b);
}

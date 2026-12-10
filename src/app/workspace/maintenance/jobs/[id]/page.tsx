import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MoreDetails } from "@/components/more-details";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import {
  assignTechnician,
  confirmPartReturn,
  deliverJob,
  issuePart,
  recordDeposit,
  recordPartUsage,
  refundDeposit,
  rejectAssignment,
  rejectPart,
  removeTechnician,
  reopenJob,
  requestPart,
  rescheduleVisit,
  saveRepairPrice,
  setJobStatus,
  settleMissingPart,
  transferToWorkshop,
  updateJobDetails,
} from "@/modules/maintenance/actions";
import { ItemPicker } from "@/modules/maintenance/item-picker";
import {
  eventLabels,
  jobKindLabels,
  jobLabel,
  jobStatus,
  maintenanceMessage,
  partStatus,
  paymentKindLabels,
  statusActionLabels,
  visitWindow,
} from "@/modules/maintenance/labels";
import { setCommissionSplit, setRepairWarranty } from "@/modules/money/actions";
import { moneyMessage } from "@/modules/money/labels";
import {
  jobEstimate,
  loadFees,
  loadJob,
  loadStaff,
  nameOf,
  openDeposits,
  partName,
  technicians,
  type Part,
} from "@/modules/maintenance/queries";
import {
  canCancel,
  isOpen,
  nextStatuses,
  partInHand,
  readyToBill,
  statusNeedsReason,
} from "@/modules/maintenance/rules";
import { accountLabels, paymentMethodLabels } from "@/modules/sales/labels";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";
import { PaymentFields } from "@/modules/maintenance/payment-fields";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="font-bold">{label}</span>
      {children}
    </label>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-semibold">{value}</dd>
    </div>
  );
}

function Hidden({ job, back }: { job: string; back: string }) {
  return (
    <>
      <input type="hidden" name="job_id" value={job} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="key" value={crypto.randomUUID()} />
    </>
  );
}

export default async function JobPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; tab?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, employee, permissions } = await requireAnyPermission(
    "repairs.read_all",
    "repairs.read_assigned",
  );
  const query = await searchParams;
  const [loaded, staff] = await Promise.all([
    loadJob(supabase, id),
    loadStaff(supabase),
  ]);
  if (!loaded) notFound();
  const { job, assignments, events, parts, payments, invoices } = loaded;
  const tab = pickTab(query.tab, ["details", "parts", "money", "history"]);
  const base = `/workspace/maintenance/jobs/${job.id}`;
  const back = tab === "details" ? base : `${base}?tab=${tab}`;
  const message =
    maintenanceMessage(query.status) ?? moneyMessage(query.status);

  const active = assignments.filter((entry) => entry.status === "active");
  const mine = active.some((entry) => entry.technician_id === employee.id);
  const canWork =
    permissions.has("repairs.intake") ||
    (permissions.has("repairs.update_assigned") && mine);
  const canAssign = permissions.has("repairs.assign");
  const canIssue = permissions.has("inventory.issue_parts");
  const canCollect =
    permissions.has("finance.collect") ||
    (permissions.has("finance.collect_assigned") && mine);
  const manager = permissions.has("finance.manage");
  const open = isOpen(job.kind, job.status);
  const invoiced = Boolean(loaded.currentInvoiceId);
  const status = jobStatus[job.status];
  const estimate = jobEstimate(job, parts);
  const deposits = openDeposits(payments);
  const moves = canWork && !invoiced ? nextStatuses(job.kind, job.status) : [];
  const allowedMoves = moves.filter(
    (move) => move !== "cancelled" || canCancel(permissions),
  );
  const canSetWarranty =
    permissions.has("repairs.intake") ||
    permissions.has("repairs.bill") ||
    manager;
  const managesCommission = permissions.has("commissions.manage");
  const [settings, splits] =
    tab === "money"
      ? await Promise.all([
          loadFees(supabase),
          managesCommission
            ? supabase
                .from("repair_commission_splits")
                .select("technician_id, share_percent")
                .eq("job_id", job.id)
                .returns<{ technician_id: string; share_percent: number }[]>()
                .then((result) => result.data ?? [])
            : [],
        ])
      : [null, []];
  const splitRows = [
    ...splits.map((entry) => ({
      technician: entry.technician_id,
      percent: String(Number(entry.share_percent)),
    })),
    ...(splits.length === 0 && job.main_technician_id
      ? [{ technician: job.main_technician_id, percent: "100" }]
      : []),
  ];
  while (splitRows.length < 3) splitRows.push({ technician: "", percent: "" });
  const myParts = (part: Part) =>
    part.technician_id === employee.id || permissions.has("repairs.intake");

  return (
    <WorkspaceShell
      title={jobLabel(job.number)}
      description={`${jobKindLabels[job.kind]} · ${job.device_type}`}
      back={
        permissions.has("repairs.read_all")
          ? {
              href:
                job.kind === "home"
                  ? "/workspace/maintenance/home-visits"
                  : "/workspace/maintenance",
              label: job.kind === "home" ? "الزيارات" : "الورشة",
            }
          : { href: "/workspace/tasks", label: "مهامي" }
      }
      actions={
        permissions.has("repairs.bill") &&
        readyToBill(job.kind, job.status) &&
        !invoiced && (
          <Link href={`${base}/bill`} className={buttonClass("primary")}>
            <ReceiptText aria-hidden />
            عمل الفاتورة
          </Link>
        )
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {status && <Badge tone={status.tone}>{status.label}</Badge>}
        {job.round > 1 && (
          <Badge tone="info">
            اتفتح تاني (مرة {formatQuantity(job.round - 1)})
          </Badge>
        )}
        {invoiced && <Badge tone="success">اتعمله فاتورة</Badge>}
      </div>
      <PageTabs
        tabs={[
          { value: "details", label: "الطلب" },
          { value: "parts", label: "القطع" },
          { value: "money", label: "الفلوس" },
          { value: "history", label: "السجل" },
        ]}
        active={tab}
        basePath={base}
        label="أقسام الطلب"
      />

      {tab === "details" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Panel title="البيانات">
              <dl className="divide-y divide-border text-sm">
                <Fact
                  label="العميل"
                  value={
                    permissions.has("repairs.read_all") ? (
                      <Link
                        href={`/workspace/customers/${job.customer_id}`}
                        className="text-primary underline"
                      >
                        {job.customer?.name ?? "—"}
                      </Link>
                    ) : (
                      (job.customer?.name ?? "—")
                    )
                  }
                />
                <Fact
                  label="الموبايل"
                  value={
                    <a dir="ltr" href={`tel:${job.customer?.phone ?? ""}`}>
                      {job.customer?.phone ?? "—"}
                    </a>
                  }
                />
                <Fact
                  label="الجهاز"
                  value={[job.device_type, job.brand, job.model]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <Fact label="العطل" value={job.problem} />
                {job.kind === "home" && (
                  <>
                    <Fact
                      label="الميعاد"
                      value={visitWindow(
                        job.appointment_date,
                        job.window_start,
                        job.window_end,
                      )}
                    />
                    <Fact label="العنوان" value={job.address_text ?? "—"} />
                  </>
                )}
                {job.outcome_reason && (
                  <Fact label="السبب" value={job.outcome_reason} />
                )}
                <Fact
                  label="الفني"
                  value={nameOf(staff, job.main_technician_id)}
                />
                <Fact label="اتسجل" value={formatDateTime(job.created_at)} />
              </dl>
              {job.origin_job_id && (
                <Link
                  href={`/workspace/maintenance/jobs/${job.origin_job_id}`}
                  className="text-sm text-primary underline"
                >
                  جاي من زيارة منزلية
                </Link>
              )}
              {job.transferred_job_id && (
                <Link
                  href={`/workspace/maintenance/jobs/${job.transferred_job_id}`}
                  className="text-sm text-primary underline"
                >
                  اتحول للورشة: افتح طلب الورشة
                </Link>
              )}
            </Panel>

            {allowedMoves.length > 0 && (
              <Panel title="الخطوة الجاية">
                <div className="flex flex-wrap gap-2">
                  {allowedMoves
                    .filter((move) => !statusNeedsReason(move))
                    .map((move) => (
                      <form key={move} action={setJobStatus}>
                        <Hidden job={job.id} back={back} />
                        <input type="hidden" name="new_status" value={move} />
                        <SubmitButton pendingText="جاري الحفظ…">
                          {statusActionLabels[move] ?? jobStatus[move]?.label}
                        </SubmitButton>
                      </form>
                    ))}
                </div>
                {allowedMoves
                  .filter((move) => statusNeedsReason(move))
                  .map((move) => (
                    <MoreDetails key={move} title={statusActionLabels[move]}>
                      <form action={setJobStatus} className="space-y-3">
                        <Hidden job={job.id} back={back} />
                        <input type="hidden" name="new_status" value={move} />
                        <Field label="السبب">
                          <Input name="note" required maxLength={500} />
                        </Field>
                        <SubmitButton
                          variant={move === "cancelled" ? "danger" : "primary"}
                          className="w-full"
                        >
                          {statusActionLabels[move]}
                        </SubmitButton>
                      </form>
                    </MoreDetails>
                  ))}
                {job.kind === "home" && open && !invoiced && (
                  <MoreDetails title="تحويل الجهاز للورشة">
                    <form action={transferToWorkshop} className="space-y-3">
                      <Hidden job={job.id} back={back} />
                      <Field label="ملاحظة">
                        <Input name="note" maxLength={500} />
                      </Field>
                      <p className="text-sm text-muted-foreground">
                        الزيارة هتتقفل بتاريخها، والعربون والقطع هيتحسبوا على
                        طلب الورشة.
                      </p>
                      <SubmitButton className="w-full">
                        تحويل للورشة
                      </SubmitButton>
                    </form>
                  </MoreDetails>
                )}
              </Panel>
            )}

            {job.kind === "workshop" &&
              invoiced &&
              ["repaired", "not_repaired"].includes(job.status) &&
              (permissions.has("repairs.bill") ||
                permissions.has("repairs.intake")) && (
                <Panel title="تسليم الجهاز">
                  <form action={deliverJob} className="space-y-3">
                    <Hidden job={job.id} back={back} />
                    <Field label="ملاحظة (اختياري)">
                      <Input name="note" maxLength={500} />
                    </Field>
                    <p className="text-sm text-muted-foreground">
                      لو لسه في فلوس على العميل، هتتسجل دين عليه.
                    </p>
                    <SubmitButton className="w-full">تم التسليم</SubmitButton>
                  </form>
                </Panel>
              )}

            {job.status === "delivered" &&
              permissions.has("repairs.intake") && (
                <MoreDetails title="العطل رجع؟ افتح الطلب تاني">
                  <form action={reopenJob} className="space-y-3">
                    <Hidden job={job.id} back={back} />
                    <Field label="السبب">
                      <Input name="reason" required maxLength={500} />
                    </Field>
                    <p className="text-sm text-muted-foreground">
                      الفاتورة القديمة مش هتتغير، وأي حساب جديد بفاتورة جديدة.
                    </p>
                    <SubmitButton className="w-full">فتح الطلب</SubmitButton>
                  </form>
                </MoreDetails>
              )}

            {job.kind === "home" &&
              open &&
              (permissions.has("repairs.intake") || canAssign) && (
                <MoreDetails title="تغيير الميعاد">
                  <form action={rescheduleVisit} className="space-y-3">
                    <Hidden job={job.id} back={back} />
                    <Field label="اليوم">
                      <Input
                        type="date"
                        name="appointment_date"
                        required
                        defaultValue={job.appointment_date ?? ""}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="من">
                        <Input
                          type="time"
                          name="window_start"
                          required
                          defaultValue={job.window_start?.slice(0, 5)}
                        />
                      </Field>
                      <Field label="لحد">
                        <Input
                          type="time"
                          name="window_end"
                          required
                          defaultValue={job.window_end?.slice(0, 5)}
                        />
                      </Field>
                    </div>
                    <Field label="السبب">
                      <Input name="reason" required maxLength={500} />
                    </Field>
                    <SubmitButton className="w-full">حفظ الميعاد</SubmitButton>
                  </form>
                </MoreDetails>
              )}
          </div>

          <div className="space-y-4">
            {canWork && open && (
              <Panel title="التشخيص">
                <form action={updateJobDetails} className="space-y-3">
                  <Hidden job={job.id} back={back} />
                  <Field label="العطل الحقيقي">
                    <Input
                      name="diagnosis"
                      maxLength={2000}
                      defaultValue={job.diagnosis ?? ""}
                    />
                  </Field>
                  <Field label="اللي اتعمل">
                    <Input
                      name="repair_details"
                      maxLength={2000}
                      defaultValue={job.repair_details ?? ""}
                    />
                  </Field>
                  <MoreDetails>
                    <div className="grid gap-3">
                      <Field label="الماركة">
                        <Input
                          name="brand"
                          maxLength={80}
                          defaultValue={job.brand ?? ""}
                        />
                      </Field>
                      <Field label="الموديل">
                        <Input
                          name="model"
                          maxLength={80}
                          defaultValue={job.model ?? ""}
                        />
                      </Field>
                      <Field label="السيريال">
                        <Input
                          name="serial_number"
                          maxLength={80}
                          dir="ltr"
                          defaultValue={job.serial_number ?? ""}
                        />
                      </Field>
                      {job.kind === "workshop" && (
                        <Field label="ميعاد التسليم المتوقع">
                          <Input
                            type="date"
                            name="expected_date"
                            defaultValue={job.expected_date ?? ""}
                          />
                        </Field>
                      )}
                    </div>
                  </MoreDetails>
                  <SubmitButton className="w-full">حفظ</SubmitButton>
                </form>
              </Panel>
            )}
            {!(canWork && open) && (job.diagnosis || job.repair_details) && (
              <Panel title="التشخيص">
                {job.diagnosis && <p>العطل: {job.diagnosis}</p>}
                {job.repair_details && <p>اللي اتعمل: {job.repair_details}</p>}
              </Panel>
            )}

            {canWork && open && !invoiced && (
              <Panel title="السعر">
                <dl className="text-sm">
                  <Fact
                    label="اتقال للعميل"
                    value={
                      job.quoted_price === null
                        ? "لسه"
                        : formatMoney(job.quoted_price)
                    }
                  />
                  <Fact label="الحساب دلوقتي" value={formatMoney(estimate)} />
                </dl>
                <form action={saveRepairPrice} className="space-y-3">
                  <Hidden job={job.id} back={back} />
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="المصنعية">
                      <Input
                        name="labor_charge"
                        inputMode="decimal"
                        defaultValue={String(Number(job.labor_charge))}
                      />
                    </Field>
                    <Field label="الكشف">
                      <Input
                        name="inspection_charge"
                        inputMode="decimal"
                        defaultValue={String(Number(job.inspection_charge))}
                      />
                    </Field>
                  </div>
                  <MoreDetails title="العميل وافق على سعر أعلى">
                    <div className="space-y-3">
                      <label className="flex min-h-11 items-center gap-2 font-bold">
                        <input
                          type="checkbox"
                          name="customer_agreed"
                          className="size-5"
                        />
                        العميل وافق
                      </label>
                      <Field label="ملاحظة (مين كلمه وإزاي)">
                        <Input name="note" maxLength={500} />
                      </Field>
                      <Field label="السعر الجديد اللي اتقال (اختياري)">
                        <Input name="quoted_price" inputMode="decimal" />
                      </Field>
                    </div>
                  </MoreDetails>
                  <SubmitButton className="w-full">حفظ السعر</SubmitButton>
                </form>
              </Panel>
            )}

            <Panel title="الفنيين">
              {active.length === 0 ? (
                <p className="text-muted-foreground">لسه مفيش فني.</p>
              ) : (
                <ul className="space-y-2">
                  {active.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {nameOf(staff, entry.technician_id)}{" "}
                        <Badge
                          tone={entry.role === "main" ? "primary" : "neutral"}
                        >
                          {entry.role === "main" ? "أساسي" : "مساعد"}
                        </Badge>
                      </span>
                      {canAssign && open && (
                        <form action={removeTechnician}>
                          <Hidden job={job.id} back={back} />
                          <input
                            type="hidden"
                            name="technician_id"
                            value={entry.technician_id}
                          />
                          <SubmitButton
                            variant="ghost"
                            className="min-h-9 text-sm"
                            pendingText="…"
                          >
                            شيل
                          </SubmitButton>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canAssign && open && (
                <form
                  action={assignTechnician}
                  className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"
                >
                  <Hidden job={job.id} back={back} />
                  <Select
                    name="technician_id"
                    required
                    aria-label="الفني"
                    defaultValue=""
                  >
                    <option value="" disabled>
                      اختار فني
                    </option>
                    {technicians(staff).map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.display_name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    name="assignment_role"
                    aria-label="الدور"
                    defaultValue="main"
                  >
                    <option value="main">أساسي</option>
                    <option value="helper">مساعد</option>
                  </Select>
                  <SubmitButton variant="secondary">تعيين</SubmitButton>
                </form>
              )}
              {mine && open && (
                <MoreDetails title="مش هقدر أعمل المهمة دي">
                  <form action={rejectAssignment} className="space-y-3">
                    <input type="hidden" name="job_id" value={job.id} />
                    <Field label="السبب">
                      <Input name="reason" required maxLength={500} />
                    </Field>
                    <SubmitButton variant="danger" className="w-full">
                      رفض المهمة
                    </SubmitButton>
                  </form>
                </MoreDetails>
              )}
            </Panel>
          </div>
        </div>
      )}

      {tab === "parts" && (
        <div className="space-y-4">
          {parts.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
              لسه مفيش قطع.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {parts.map((part) => {
                const state = partStatus[part.status];
                const inHand = partInHand(part);
                return (
                  <li
                    key={part.id}
                    className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{partName(part)}</span>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      مع {nameOf(staff, part.technician_id)} · مطلوب{" "}
                      {formatQuantity(part.quantity_requested)}
                    </p>
                    {part.status === "issued" && (
                      <dl className="grid grid-cols-3 gap-2 text-center text-sm">
                        {(
                          [
                            ["اتصرف", part.quantity_issued],
                            ["اتركب", part.consumed],
                            ["معاه", inHand],
                            ["مرتجع مستني", part.return_pending],
                            ["رجع المخزن", part.returned],
                            [
                              "تالف / ناقص",
                              Number(part.damaged) + Number(part.missing),
                            ],
                          ] as const
                        ).map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-lg bg-surface p-2"
                          >
                            <dt className="text-xs text-muted-foreground">
                              {label}
                            </dt>
                            <dd className="font-bold">
                              {formatQuantity(value)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {part.rejected_reason && (
                      <p className="text-sm">
                        سبب الرفض: {part.rejected_reason}
                      </p>
                    )}
                    {part.missing_reason && (
                      <p className="text-sm">
                        الناقص: {part.missing_reason}
                        {part.missing_settlement &&
                          ` · التسوية: ${part.missing_settlement}`}
                      </p>
                    )}
                    {part.invoice_id && (
                      <Badge tone="success">دخلت الفاتورة</Badge>
                    )}

                    {part.status === "requested" && canIssue && (
                      <div className="space-y-2">
                        <form action={issuePart} className="space-y-2">
                          <input type="hidden" name="part_id" value={part.id} />
                          <input type="hidden" name="back" value={back} />
                          <input
                            type="hidden"
                            name="key"
                            value={crypto.randomUUID()}
                          />
                          {part.product?.serialized && (
                            <Field label="السيريالات (واحد في كل سطر)">
                              <textarea
                                name="serials"
                                rows={2}
                                dir="ltr"
                                className="rounded-lg border border-input bg-background p-2"
                              />
                            </Field>
                          )}
                          <SubmitButton className="w-full">
                            صرف للفني
                          </SubmitButton>
                        </form>
                        <MoreDetails title="رفض الطلب">
                          <form action={rejectPart} className="space-y-2">
                            <input
                              type="hidden"
                              name="part_id"
                              value={part.id}
                            />
                            <input type="hidden" name="back" value={back} />
                            <Input
                              name="reason"
                              required
                              maxLength={500}
                              aria-label="سبب الرفض"
                              placeholder="السبب"
                            />
                            <SubmitButton variant="danger" className="w-full">
                              رفض
                            </SubmitButton>
                          </form>
                        </MoreDetails>
                      </div>
                    )}

                    {part.status === "issued" &&
                      !part.invoice_id &&
                      canWork &&
                      myParts(part) && (
                        <MoreDetails title="سجل الاستخدام">
                          <form action={recordPartUsage} className="space-y-3">
                            <input
                              type="hidden"
                              name="part_id"
                              value={part.id}
                            />
                            <input type="hidden" name="back" value={back} />
                            <input
                              type="hidden"
                              name="key"
                              value={crypto.randomUUID()}
                            />
                            <div className="grid grid-cols-2 gap-3">
                              <Field label="اتركب">
                                <Input
                                  name="consumed"
                                  inputMode="decimal"
                                  defaultValue={String(Number(part.consumed))}
                                />
                              </Field>
                              <Field label="هيرجع المخزن">
                                <Input
                                  name="return_pending"
                                  inputMode="decimal"
                                  defaultValue={String(
                                    Number(part.return_pending),
                                  )}
                                />
                              </Field>
                              <Field label="تالف">
                                <Input
                                  name="damaged"
                                  inputMode="decimal"
                                  defaultValue={String(Number(part.damaged))}
                                />
                              </Field>
                              <Field label="ناقص">
                                <Input
                                  name="missing"
                                  inputMode="decimal"
                                  defaultValue={String(Number(part.missing))}
                                />
                              </Field>
                            </div>
                            <Field label="سبب الناقص">
                              <Input
                                name="missing_reason"
                                maxLength={500}
                                defaultValue={part.missing_reason ?? ""}
                              />
                            </Field>
                            <SubmitButton className="w-full">حفظ</SubmitButton>
                          </form>
                        </MoreDetails>
                      )}

                    {Number(part.return_pending) > 0 && canIssue && (
                      <form
                        action={confirmPartReturn}
                        className="flex flex-wrap items-end gap-2"
                      >
                        <input type="hidden" name="part_id" value={part.id} />
                        <input type="hidden" name="back" value={back} />
                        <input
                          type="hidden"
                          name="key"
                          value={crypto.randomUUID()}
                        />
                        <Field label="استلمت كام؟">
                          <Input
                            name="amount"
                            inputMode="decimal"
                            required
                            defaultValue={String(Number(part.return_pending))}
                            className="w-28"
                          />
                        </Field>
                        <SubmitButton variant="secondary">
                          تأكيد استلام المرتجع
                        </SubmitButton>
                      </form>
                    )}

                    {Number(part.missing) > 0 &&
                      !part.missing_settled_at &&
                      manager && (
                        <MoreDetails title="تسوية الناقص">
                          <form
                            action={settleMissingPart}
                            className="space-y-2"
                          >
                            <input
                              type="hidden"
                              name="part_id"
                              value={part.id}
                            />
                            <input type="hidden" name="back" value={back} />
                            <Input
                              name="settlement"
                              required
                              maxLength={500}
                              aria-label="التسوية"
                              placeholder="اتفقنا على إيه؟"
                            />
                            <SubmitButton className="w-full">حفظ</SubmitButton>
                          </form>
                        </MoreDetails>
                      )}
                  </li>
                );
              })}
            </ul>
          )}

          {open &&
            !invoiced &&
            (canWork || canIssue) &&
            (permissions.has("repairs.intake") ||
              canIssue ||
              permissions.has("inventory.request_parts")) && (
              <Panel title="طلب قطعة">
                <form action={requestPart} className="space-y-3">
                  <Hidden job={job.id} back={back} />
                  <ItemPicker />
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="الكمية">
                      <Input
                        name="quantity"
                        inputMode="decimal"
                        required
                        defaultValue="1"
                      />
                    </Field>
                    {(permissions.has("repairs.intake") || canIssue) &&
                    !mine ? (
                      <Field label="للفني">
                        <Select name="technician_id" required defaultValue="">
                          <option value="" disabled>
                            اختار
                          </option>
                          {active.map((entry) => (
                            <option
                              key={entry.technician_id}
                              value={entry.technician_id}
                            >
                              {nameOf(staff, entry.technician_id)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    ) : null}
                  </div>
                  <Field label="ملاحظة (اختياري)">
                    <Input name="note" maxLength={500} />
                  </Field>
                  <SubmitButton className="w-full">طلب القطعة</SubmitButton>
                </form>
              </Panel>
            )}
        </div>
      )}

      {tab === "money" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Panel title="الحساب">
              <dl className="divide-y divide-border text-sm">
                <Fact
                  label="اتقال للعميل"
                  value={
                    job.quoted_price === null
                      ? "لسه"
                      : formatMoney(job.quoted_price)
                  }
                />
                {!invoiced && (
                  <Fact label="الحساب دلوقتي" value={formatMoney(estimate)} />
                )}
                <Fact label="عربون لسه متخصمش" value={formatMoney(deposits)} />
              </dl>
            </Panel>
            {invoices.length > 0 && (
              <Panel title="الفواتير">
                <ul className="space-y-2">
                  {invoices.map((invoice) => (
                    <li key={invoice.invoice_id}>
                      <Link
                        href={`/workspace/maintenance/invoices/${invoice.invoice_id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 hover:border-primary/40"
                      >
                        <span className="font-bold">
                          فاتورة {formatQuantity(invoice.number)}
                        </span>
                        <span className="text-sm">
                          {formatMoney(invoice.total)}
                          {Number(invoice.balance) > 0 && (
                            <Badge tone="danger" className="ms-2">
                              باقي {formatMoney(invoice.balance)}
                            </Badge>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <Panel title="الفلوس اللي اتدفعت">
              {payments.length === 0 ? (
                <p className="text-muted-foreground">لسه مفيش.</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex items-start justify-between gap-2 py-2"
                    >
                      <span>
                        {paymentKindLabels[payment.kind]} ·{" "}
                        {paymentMethodLabels[
                          payment.method as keyof typeof paymentMethodLabels
                        ] ?? payment.method}
                        <span className="block text-xs text-muted-foreground">
                          {payment.account === "custody"
                            ? `عهدة مع ${nameOf(staff, payment.collected_by)}`
                            : (accountLabels[payment.account] ??
                              payment.account)}{" "}
                          · {formatDateTime(payment.created_at)}
                        </span>
                      </span>
                      <span
                        className={
                          payment.kind === "refund"
                            ? "font-bold text-destructive"
                            : "font-bold"
                        }
                      >
                        {payment.kind === "refund" ? "- " : ""}
                        {formatMoney(payment.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <div className="space-y-4">
            {settings && (
              <Panel title="ضمان الصيانة">
                <p className="text-sm">
                  {`${formatQuantity(job.warranty_days ?? settings.repair_warranty_days)} يوم`}
                  {job.warranty_days === null && (
                    <span className="text-muted-foreground"> (الافتراضي)</span>
                  )}
                </p>
                {canSetWarranty && !invoiced && (
                  <form action={setRepairWarranty} className="flex gap-2">
                    <input type="hidden" name="job_id" value={job.id} />
                    <Input
                      name="warranty_days"
                      inputMode="numeric"
                      aria-label="أيام الضمان"
                      placeholder={String(settings.repair_warranty_days)}
                      defaultValue={
                        job.warranty_days === null
                          ? ""
                          : String(job.warranty_days)
                      }
                    />
                    <SubmitButton variant="secondary">حفظ</SubmitButton>
                  </form>
                )}
              </Panel>
            )}
            {managesCommission && (
              <MoreDetails title="تقسيم عمولة الفنيين">
                <form action={setCommissionSplit} className="space-y-3">
                  <input type="hidden" name="job_id" value={job.id} />
                  <p className="text-sm text-muted-foreground">
                    لو سبته فاضي، الفني الأساسي بياخد العمولة كلها. المجموع لازم
                    يكون ١٠٠٪.
                  </p>
                  {splitRows.map((row, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2"
                    >
                      <Select
                        name="technician_id"
                        defaultValue={row.technician}
                        aria-label={`الفني ${index + 1}`}
                      >
                        <option value="">—</option>
                        {technicians(staff).map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.display_name}
                          </option>
                        ))}
                      </Select>
                      <Input
                        name="percent"
                        inputMode="decimal"
                        placeholder="٪"
                        aria-label={`نسبة الفني ${index + 1}`}
                        defaultValue={row.percent}
                      />
                    </div>
                  ))}
                  <SubmitButton className="w-full">حفظ التقسيم</SubmitButton>
                </form>
              </MoreDetails>
            )}
            {canCollect && open && !invoiced && (
              <Panel title="تحصيل عربون">
                <form action={recordDeposit} className="space-y-3">
                  <Hidden job={job.id} back={back} />
                  <PaymentFields />
                  {!permissions.has("finance.collect") && (
                    <p className="text-sm text-muted-foreground">
                      الكاش هيتسجل عهدة معاك لحد ما تسلمه للخزنة. التحويلات
                      بتروح لحساب الشركة.
                    </p>
                  )}
                  <SubmitButton className="w-full">تسجيل العربون</SubmitButton>
                </form>
              </Panel>
            )}
            {manager && deposits > 0 && (
              <MoreDetails title="رد عربون للعميل">
                <form action={refundDeposit} className="space-y-3">
                  <Hidden job={job.id} back={back} />
                  <PaymentFields withReference={false} />
                  <Field label="السبب">
                    <Input name="note" required maxLength={500} />
                  </Field>
                  <SubmitButton variant="danger" className="w-full">
                    رد المبلغ
                  </SubmitButton>
                </form>
              </MoreDetails>
            )}
          </div>
        </div>
      )}

      {tab === "history" && (
        <ol className="space-y-2">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-2xl border border-border bg-card p-3 shadow-sm"
            >
              <p className="font-bold">
                {eventLabels[event.kind] ?? event.kind}
                {event.to_status &&
                  ` ← ${jobStatus[event.to_status]?.label ?? event.to_status}`}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatDateTime(event.occurred_at)} ·{" "}
                {nameOf(staff, event.actor_id)}
              </p>
              {event.note && <p className="text-sm">{event.note}</p>}
              {typeof event.detail.amount === "number" && (
                <p className="text-sm">{formatMoney(event.detail.amount)}</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </WorkspaceShell>
  );
}

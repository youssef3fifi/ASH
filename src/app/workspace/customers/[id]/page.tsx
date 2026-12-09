import { Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MoreDetails } from "@/components/more-details";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { customerReadCodes } from "@/modules/maintenance/access";
import {
  addAddress,
  archiveAddress,
  collectDebt,
  createComplaint,
  saveProductRequest,
  updateCustomer,
} from "@/modules/maintenance/actions";
import {
  ComplaintUpdate,
  RequestRow,
} from "@/modules/maintenance/customer-rows";
import { ItemPicker } from "@/modules/maintenance/item-picker";
import { JobList } from "@/modules/maintenance/job-list";
import {
  complaintLabel,
  complaintStatus,
  maintenanceMessage,
} from "@/modules/maintenance/labels";
import { PaymentFields } from "@/modules/maintenance/payment-fields";
import {
  arrivedProducts,
  loadComplaints,
  loadCustomer,
  loadJobs,
  loadProductRequests,
  loadStaff,
  type InvoiceBalance,
} from "@/modules/maintenance/queries";
import { invoiceLabel } from "@/modules/sales/labels";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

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

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; tab?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, permissions } = await requireAnyPermission(
    ...customerReadCodes,
  );
  const query = await searchParams;
  const loaded = await loadCustomer(supabase, id);
  if (!loaded) notFound();
  const { customer, addresses, samePhone } = loaded;
  const tab = pickTab(query.tab, ["repairs", "info", "complaints", "requests"]);
  const base = `/workspace/customers/${id}`;
  const back = tab === "repairs" ? base : `${base}?tab=${tab}`;
  const message = maintenanceMessage(query.status);
  const canEdit =
    permissions.has("customers.manage") ||
    permissions.has("sales.checkout") ||
    permissions.has("repairs.intake");
  const readsRepairs = permissions.has("repairs.read_all");

  const [jobs, staff, balances, complaints, requests] = await Promise.all([
    tab === "repairs" && readsRepairs
      ? loadJobs(supabase, { customer: id })
      : [],
    tab === "repairs" ? loadStaff(supabase) : new Map(),
    tab === "repairs"
      ? supabase
          .from("repair_invoice_balances")
          .select(
            "invoice_id, job_id, customer_id, number, total, products_total, repair_total, created_at, paid, balance",
          )
          .eq("customer_id", id)
          .order("created_at", { ascending: false })
          .returns<InvoiceBalance[]>()
      : null,
    tab === "complaints" ? loadComplaints(supabase, { customer: id }) : [],
    tab === "requests" ? loadProductRequests(supabase, { customer: id }) : [],
  ]);
  const invoices = balances?.data ?? [];
  const owed = invoices.reduce(
    (sum, invoice) => sum + Math.max(Number(invoice.balance), 0),
    0,
  );
  const arrived =
    tab === "requests"
      ? await arrivedProducts(supabase, requests)
      : new Set<string>();

  return (
    <WorkspaceShell
      title={customer.name}
      description={
        <a dir="ltr" href={`tel:${customer.phone}`}>
          {customer.phone}
        </a>
      }
      back={{ href: "/workspace/customers", label: "العملاء" }}
      actions={
        permissions.has("repairs.intake") && (
          <Link
            href="/workspace/maintenance/new"
            className={buttonClass("secondary")}
          >
            <Plus aria-hidden />
            طلب صيانة
          </Link>
        )
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {samePhone.length > 0 && (
        <StatusMessage tone="info" className="mb-4 max-w-xl">
          {`نفس الرقم متسجل باسم: ${samePhone.map((other) => other.name).join("، ")}`}
        </StatusMessage>
      )}
      <PageTabs
        tabs={[
          { value: "repairs", label: "الصيانة والحساب" },
          { value: "info", label: "البيانات" },
          { value: "complaints", label: "الشكاوى" },
          { value: "requests", label: "طلبات أصناف" },
        ]}
        active={tab}
        basePath={base}
        label="أقسام العميل"
      />

      {tab === "repairs" && (
        <div className="space-y-6">
          {owed > 0 && (
            <StatusMessage tone="error" className="max-w-xl">
              {`على العميل ${formatMoney(owed)}`}
            </StatusMessage>
          )}
          {invoices.length > 0 && (
            <Panel title="فواتير الصيانة">
              <ul className="space-y-3">
                {invoices.map((invoice) => (
                  <li
                    key={invoice.invoice_id}
                    className="space-y-2 rounded-xl border border-border p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/workspace/maintenance/invoices/${invoice.invoice_id}`}
                        className="font-bold text-primary underline"
                      >
                        {invoiceLabel(invoice.number)}
                      </Link>
                      <span className="text-sm">
                        {formatMoney(invoice.total)} ·{" "}
                        {formatDateTime(invoice.created_at)}
                      </span>
                    </div>
                    {Number(invoice.balance) > 0 && (
                      <>
                        <Badge tone="danger">
                          باقي {formatMoney(invoice.balance)}
                        </Badge>
                        {permissions.has("finance.collect") && (
                          <MoreDetails title="تحصيل">
                            <form action={collectDebt} className="space-y-3">
                              <input
                                type="hidden"
                                name="invoice_id"
                                value={invoice.invoice_id}
                              />
                              <input type="hidden" name="back" value={back} />
                              <input
                                type="hidden"
                                name="key"
                                value={crypto.randomUUID()}
                              />
                              <PaymentFields
                                defaultAmount={Number(invoice.balance)}
                              />
                              <SubmitButton className="w-full">
                                تحصيل
                              </SubmitButton>
                            </form>
                          </MoreDetails>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {readsRepairs && (
            <section>
              <h2 className="mb-3 text-lg font-bold">الأجهزة</h2>
              <JobList jobs={jobs} staff={staff} empty="مفيش طلبات صيانة." />
            </section>
          )}
        </div>
      )}

      {tab === "info" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="العناوين">
            {addresses.length === 0 ? (
              <p className="text-muted-foreground">مفيش عناوين.</p>
            ) : (
              <ul className="divide-y divide-border">
                {addresses.map((address) => (
                  <li
                    key={address.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <span>
                      {address.label && (
                        <span className="font-bold">{address.label}: </span>
                      )}
                      {address.address}
                    </span>
                    {canEdit && (
                      <form action={archiveAddress}>
                        <input
                          type="hidden"
                          name="address_id"
                          value={address.id}
                        />
                        <input type="hidden" name="back" value={back} />
                        <SubmitButton
                          variant="ghost"
                          className="min-h-9 text-sm"
                          pendingText="…"
                        >
                          حذف
                        </SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canEdit && (
              <form action={addAddress} className="space-y-3">
                <input type="hidden" name="customer_id" value={customer.id} />
                <Field label="عنوان جديد">
                  <Input name="address" required maxLength={300} />
                </Field>
                <Field label="اسمه (اختياري)">
                  <Input
                    name="address_label"
                    maxLength={40}
                    placeholder="البيت، الشغل…"
                  />
                </Field>
                <SubmitButton variant="secondary" className="w-full">
                  إضافة العنوان
                </SubmitButton>
              </form>
            )}
          </Panel>
          {canEdit && (
            <Panel title="تعديل البيانات">
              <form action={updateCustomer} className="space-y-3">
                <input type="hidden" name="customer_id" value={customer.id} />
                <Field label="الاسم">
                  <Input
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={customer.name}
                  />
                </Field>
                <Field label="رقم الموبايل">
                  <Input
                    name="phone"
                    required
                    inputMode="tel"
                    dir="ltr"
                    defaultValue={customer.phone}
                  />
                </Field>
                <Field label="ملاحظات">
                  <Input
                    name="notes"
                    maxLength={500}
                    defaultValue={customer.notes ?? ""}
                  />
                </Field>
                <SubmitButton className="w-full">حفظ</SubmitButton>
              </form>
            </Panel>
          )}
        </div>
      )}

      {tab === "complaints" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <ul className="space-y-3">
            {complaints.length === 0 && (
              <li className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
                مفيش شكاوى.
              </li>
            )}
            {complaints.map((complaint) => {
              const state = complaintStatus[complaint.status];
              return (
                <li
                  key={complaint.id}
                  className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">
                      {complaintLabel(complaint.number)}
                    </span>
                    <Badge tone={state.tone}>{state.label}</Badge>
                    <span className="text-sm text-muted-foreground">
                      {formatDateTime(complaint.created_at)}
                    </span>
                  </div>
                  <p>{complaint.details}</p>
                  {complaint.resolution && (
                    <p className="text-sm">الحل: {complaint.resolution}</p>
                  )}
                  {complaint.status !== "resolved" && canEdit && (
                    <ComplaintUpdate id={complaint.id} back={back} />
                  )}
                </li>
              );
            })}
          </ul>
          {canEdit && (
            <Panel title="شكوى جديدة">
              <form action={createComplaint} className="space-y-3">
                <input type="hidden" name="customer_id" value={customer.id} />
                <input type="hidden" name="back" value={back} />
                <Field label="الشكوى">
                  <Input name="details" required maxLength={1000} />
                </Field>
                <SubmitButton className="w-full">تسجيل</SubmitButton>
              </form>
            </Panel>
          )}
        </div>
      )}

      {tab === "requests" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <ul className="space-y-3">
            {requests.length === 0 && (
              <li className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
                مفيش طلبات.
              </li>
            )}
            {requests.map((request) => (
              <li
                key={request.id}
                className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <RequestRow
                  request={request}
                  arrived={Boolean(
                    request.product_id && arrived.has(request.product_id),
                  )}
                  back={back}
                  canEdit={canEdit}
                />
              </li>
            ))}
          </ul>
          {canEdit && (
            <Panel title="العميل عايز صنف مش موجود">
              <form action={saveProductRequest} className="space-y-3">
                <input type="hidden" name="customer_id" value={customer.id} />
                <input type="hidden" name="back" value={back} />
                <ItemPicker allowText />
                <Field label="الكمية">
                  <Input
                    name="quantity"
                    inputMode="decimal"
                    required
                    defaultValue="1"
                  />
                </Field>
                <Field label="ملاحظة (اختياري)">
                  <Input name="note" maxLength={500} />
                </Field>
                <SubmitButton className="w-full">تسجيل الطلب</SubmitButton>
              </form>
            </Panel>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}

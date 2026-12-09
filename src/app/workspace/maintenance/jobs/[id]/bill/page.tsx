import { notFound, redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { isUuid } from "@/modules/inventory/parse";
import { BillForm } from "@/modules/maintenance/bill-form";
import { jobLabel } from "@/modules/maintenance/labels";
import { loadJob, openDeposits, partName } from "@/modules/maintenance/queries";
import { readyToBill } from "@/modules/maintenance/rules";
import { loadPriceLists } from "@/modules/sales/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function BillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, permissions } = await requireAnyPermission("repairs.bill");
  const [loaded, lists] = await Promise.all([
    loadJob(supabase, id),
    loadPriceLists(supabase),
  ]);
  if (!loaded) notFound();
  const { job, parts, payments } = loaded;
  const jobPage = `/workspace/maintenance/jobs/${job.id}`;
  if (loaded.currentInvoiceId)
    redirect(`/workspace/maintenance/invoices/${loaded.currentInvoiceId}`);
  if (!readyToBill(job.kind, job.status))
    redirect(`${jobPage}?status=not_ready_to_bill`);
  return (
    <WorkspaceShell
      title={`فاتورة ${jobLabel(job.number)}`}
      description={`${job.customer?.name ?? ""} · ${job.device_type}`}
      back={{ href: jobPage, label: "الطلب" }}
    >
      <BillForm
        jobId={job.id}
        labor={Number(job.labor_charge)}
        inspection={Number(job.inspection_charge)}
        quoted={job.quoted_price === null ? null : Number(job.quoted_price)}
        parts={parts
          .filter(
            (part) =>
              part.status === "issued" &&
              !part.invoice_id &&
              Number(part.consumed) > 0,
          )
          .map((part) => ({
            id: part.id,
            name: partName(part),
            consumed: Number(part.consumed),
            unitPrice:
              part.unit_price === null ? null : Number(part.unit_price),
          }))}
        deposits={openDeposits(payments)}
        retailListId={lists.find((list) => list.code === "retail")?.id ?? null}
        canSellProducts={permissions.has("sales.checkout")}
      />
    </WorkspaceShell>
  );
}

import { HandCoins, ReceiptText, Wrench } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { isUuid } from "@/modules/inventory/parse";
import type { CartLine } from "@/modules/sales/cart";
import { invoiceLabel, salesMessage, shiftLabel } from "@/modules/sales/labels";
import { OpenShiftForm } from "@/modules/sales/open-shift-form";
import { PointOfSale, type PosEdit } from "@/modules/sales/pos";
import {
  loadInvoice,
  loadOpenShift,
  loadPosProducts,
  loadPriceLists,
  loadSaleCatalog,
} from "@/modules/sales/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; edit?: string }>;
}) {
  const params = await searchParams;
  const editing = isUuid(params.edit) ? params.edit : null;
  const { supabase, employee, permissions } = await requireAnyPermission(
    "sales.checkout",
    ...(editing ? ["sales.correct_history"] : []),
  );
  const message = salesMessage(params.status);
  const canCorrectHistory = permissions.has("sales.correct_history");
  const shift = permissions.has("sales.checkout")
    ? await loadOpenShift(supabase, employee.id)
    : null;

  if (!shift && !(editing && canCorrectHistory)) {
    return (
      <WorkspaceShell
        title="فتح وردية"
        description="عِد الدرج قبل ما تبدأ البيع."
      >
        {message && (
          <StatusMessage tone={message.tone} className="mb-6 max-w-md">
            {message.text}
          </StatusMessage>
        )}
        <OpenShiftForm />
      </WorkspaceShell>
    );
  }

  const [priceLists, catalog] = await Promise.all([
    loadPriceLists(supabase),
    loadSaleCatalog(supabase),
  ]);
  let edit: PosEdit | undefined;
  if (editing) {
    const loaded = await loadInvoice(supabase, editing);
    if (!loaded || loaded.invoice.status !== "final")
      redirect("/workspace/sales");
    const { invoice, lines } = loaded;
    if (
      !canCorrectHistory &&
      (invoice.cashier_id !== employee.id || invoice.shift_id !== shift?.id)
    )
      redirect(`/workspace/sales/${invoice.id}?status=invoice_locked`);
    const products = new Map(
      (
        await loadPosProducts(supabase, [
          ...new Set(
            lines.flatMap((line) => (line.product_id ? [line.product_id] : [])),
          ),
        ])
      ).map((product) => [product.id, product]),
    );
    const cartLines: CartLine[] = lines.map((line) => {
      const product = line.product_id
        ? products.get(line.product_id)
        : undefined;
      return {
        key: `saved-${line.id}`,
        kind: line.kind,
        // Stock this invoice holds comes back when it is revised.
        product: product && {
          ...product,
          available:
            product.available +
            Number(line.quantity) *
              (product.units.find((unit) => unit.unit_id === line.unit_id)
                ?.factor ?? 1),
        },
        description: line.description,
        unitId: line.unit_id,
        quantity: String(Number(line.quantity)),
        price: String(Number(line.unit_price)),
        lineDiscount: Number(line.line_discount)
          ? String(Number(line.line_discount))
          : "",
        serials: (line.serials ?? []).join("\n"),
      };
    });
    edit = {
      invoiceId: invoice.id,
      number: invoice.number,
      priceListId: invoice.price_list_id ?? priceLists[0]?.id ?? 0,
      customer: invoice.customer_id
        ? {
            id: invoice.customer_id,
            name: invoice.customer_name ?? "",
            phone: invoice.customer_phone ?? "",
          }
        : null,
      discount: Number(invoice.discount)
        ? String(Number(invoice.discount))
        : "",
      internalNote: invoice.internal_note ?? "",
      customerNote: invoice.customer_note ?? "",
      lines: cartLines,
    };
  }

  return (
    <WorkspaceShell
      title={edit ? `تعديل ${invoiceLabel(edit.number)}` : "بيع"}
      description={shift ? shiftLabel(shift.number) : undefined}
      back={
        edit
          ? {
              href: `/workspace/sales/${edit.invoiceId}`,
              label: "رجوع للفاتورة",
            }
          : undefined
      }
      actions={
        edit ? undefined : (
          <>
            {permissions.has("repairs.bill") && (
              <Link
                href="/workspace/maintenance?view=ready"
                className={buttonClass("secondary")}
              >
                <Wrench aria-hidden />
                فاتورة صيانة أو عربون
              </Link>
            )}
            {permissions.has("finance.collect") && (
              <Link
                href="/workspace/customers/debts"
                className={buttonClass("secondary")}
              >
                <HandCoins aria-hidden />
                تحصيل دين
              </Link>
            )}
            <Link
              href="/workspace/sales/shift"
              className={buttonClass("secondary")}
            >
              <ReceiptText aria-hidden />
              ورديتي
            </Link>
          </>
        )
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-4 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <PointOfSale
        priceLists={priceLists.map(({ id, name }) => ({ id, name }))}
        catalog={catalog.products}
        categories={catalog.categories}
        canSellBelowMinimum={permissions.has("sales.below_minimum")}
        edit={edit}
      />
    </WorkspaceShell>
  );
}

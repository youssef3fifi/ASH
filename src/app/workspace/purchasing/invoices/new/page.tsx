import { FilePlus2 } from "lucide-react";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { isUuid } from "@/modules/inventory/parse";
import { confirmPurchase } from "@/modules/purchasing/actions";
import {
  PurchaseInvoiceForm,
  type OrderPrefill,
} from "@/modules/purchasing/purchase-forms";
import {
  loadPickerProducts,
  loadSuppliers,
  loadUnits,
} from "@/modules/purchasing/queries";
import { cairoToday, requirePurchasing } from "@/modules/purchasing/session";

export default async function NewPurchaseInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { supabase, user } = await requirePurchasing();
  const params = await searchParams;
  const [{ suppliers, balances }, products, units] = await Promise.all([
    loadSuppliers(supabase),
    loadPickerProducts(supabase),
    loadUnits(supabase),
  ]);

  let order: OrderPrefill | undefined;
  if (params.order) {
    if (!isUuid(params.order)) redirect("/workspace/purchasing/orders");
    const { data } = await supabase
      .from("purchase_orders")
      .select(
        "id, number, status, supplier_id, purchase_order_lines(id, product_id, unit_id, quantity, quantity_base, quantity_received_base, expected_price)",
      )
      .eq("id", params.order)
      .maybeSingle<{
        id: string;
        number: string;
        status: string;
        supplier_id: string;
        purchase_order_lines: {
          id: number;
          product_id: string;
          unit_id: number;
          quantity: number;
          quantity_base: number;
          quantity_received_base: number;
          expected_price: number | null;
        }[];
      }>();
    if (!data || data.status !== "open")
      redirect("/workspace/purchasing/orders");
    order = {
      id: data.id,
      number: data.number,
      supplierId: data.supplier_id,
      lines: data.purchase_order_lines
        .filter((line) => line.quantity_received_base < line.quantity_base)
        .sort((a, b) => a.id - b.id)
        .map((line) => {
          const factor = Number(line.quantity_base) / Number(line.quantity);
          return {
            orderLineId: line.id,
            productId: line.product_id,
            unitId: line.unit_id,
            remaining:
              Math.round(
                ((Number(line.quantity_base) -
                  Number(line.quantity_received_base)) /
                  factor) *
                  100,
              ) / 100,
            expectedPrice: line.expected_price,
          };
        }),
    };
  }

  return (
    <WorkspaceShell
      title={order ? `استلام من أمر ${order.number}` : "فاتورة شراء جديدة"}
      description="كل دفعة بضاعة بتتسجل بفاتورة لوحدها، وبتدخل المخزون فوراً. عدّل الكميات للي وصل فعلاً."
      icon={FilePlus2}
      user={user}
      back={{
        href: order
          ? `/workspace/purchasing/orders/${order.id}`
          : "/workspace/purchasing",
        label: "رجوع",
      }}
    >
      <PurchaseInvoiceForm
        action={confirmPurchase}
        suppliers={suppliers
          .filter((s) => s.active || s.id === order?.supplierId)
          .map((s) => ({
            id: s.id,
            name: s.name,
            phone: s.phone,
            credit: Number(balances.get(s.id)?.credit ?? 0),
          }))}
        products={products}
        units={units.map((unit) => ({ id: unit.id, name: unit.name }))}
        order={order}
        today={cairoToday()}
      />
    </WorkspaceShell>
  );
}

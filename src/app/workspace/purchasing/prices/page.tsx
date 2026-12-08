import { Scale } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { loadPickerProducts, requireData } from "@/modules/purchasing/queries";
import { formatDate, requirePurchasing } from "@/modules/purchasing/session";

type PriceRow = {
  id: number;
  quantity_base: number;
  supplier_amount: number;
  unit_cost: number;
  purchase_invoices: {
    id: string;
    number: string;
    invoice_date: string;
    supplier_id: string | null;
    supplier_label: string | null;
    suppliers: { name: string } | null;
  };
};

/** Compares what each supplier charged per base unit. Sale prices are never touched. */
export default async function PurchasePricesPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const { supabase, user } = await requirePurchasing();
  const params = await searchParams;
  const products = await loadPickerProducts(supabase);
  const selected = isUuid(params.product)
    ? products.find((p) => p.id === params.product)
    : undefined;
  const rows = selected
    ? requireData(
        await supabase
          .from("purchase_invoice_lines")
          .select(
            "id, quantity_base, supplier_amount, unit_cost, purchase_invoices!inner(id, number, invoice_date, supplier_id, supplier_label, suppliers(name))",
          )
          .eq("product_id", selected.id)
          .order("id", { ascending: false })
          .limit(300)
          .returns<PriceRow[]>(),
        "purchase prices",
      )
    : [];
  const baseUnit = selected?.units.find(
    (u) => u.id === selected.baseUnitId,
  )?.name;
  const supplierName = (row: PriceRow) =>
    row.purchase_invoices.suppliers?.name ??
    row.purchase_invoices.supplier_label ??
    "بدون مورد";
  const summary = [
    ...Map.groupBy(rows, (row) => supplierName(row)).entries(),
  ].map(([name, entries]) => {
    const prices = entries.map(
      (row) => Number(row.supplier_amount) / Number(row.quantity_base),
    );
    return {
      name,
      last: prices[0],
      lowest: Math.min(...prices),
      count: entries.length,
    };
  });

  return (
    <WorkspaceShell
      title="مقارنة أسعار الموردين"
      description="سعر الشراء لكل وحدة من كل مورد عبر الوقت. أسعار البيع مبتتغيرش من هنا."
      icon={Scale}
      user={user}
      back={{ href: "/workspace/purchasing", label: "العودة للمشتريات" }}
    >
      <form className="mb-6 flex flex-wrap items-center gap-3">
        <Select
          name="product"
          defaultValue={selected?.id ?? ""}
          aria-label="الصنف"
          className="min-w-72"
        >
          <option value="">اختار الصنف</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.title} ({product.sku})
            </option>
          ))}
        </Select>
        <button className={buttonClass("primary")}>عرض</button>
      </form>

      {selected && (
        <>
          <div className="mb-6 overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="bg-surface text-muted-foreground">
                <tr>
                  <th className="p-3 text-start font-bold">المورد</th>
                  <th className="p-3 text-start font-bold">
                    آخر سعر / {baseUnit}
                  </th>
                  <th className="p-3 text-start font-bold">أقل سعر</th>
                  <th className="p-3 text-start font-bold">عدد الفواتير</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((entry) => (
                  <tr key={entry.name} className="border-t border-border">
                    <td className="p-3 font-bold">{entry.name}</td>
                    <td className="p-3">{formatMoney(entry.last)}</td>
                    <td className="p-3">{formatMoney(entry.lowest)}</td>
                    <td className="p-3">{formatQuantity(entry.count)}</td>
                  </tr>
                ))}
                {!summary.length && (
                  <tr>
                    <td
                      colSpan={4}
                      className="p-6 text-center text-muted-foreground"
                    >
                      الصنف ده لسه متشتراش بفاتورة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {rows.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="bg-surface text-muted-foreground">
                  <tr>
                    <th className="p-3 text-start font-bold">التاريخ</th>
                    <th className="p-3 text-start font-bold">الفاتورة</th>
                    <th className="p-3 text-start font-bold">المورد</th>
                    <th className="p-3 text-start font-bold">الكمية</th>
                    <th className="p-3 text-start font-bold">
                      سعر المورد / {baseUnit}
                    </th>
                    <th className="p-3 text-start font-bold">التكلفة بالنقل</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-border">
                      <td className="p-3">
                        {formatDate(row.purchase_invoices.invoice_date)}
                      </td>
                      <td className="p-3">
                        <Link
                          href={`/workspace/purchasing/invoices/${row.purchase_invoices.id}`}
                          className="text-primary hover:underline"
                          dir="ltr"
                        >
                          {row.purchase_invoices.number}
                        </Link>
                      </td>
                      <td className="p-3">{supplierName(row)}</td>
                      <td className="p-3">
                        {formatQuantity(row.quantity_base)}
                      </td>
                      <td className="p-3">
                        {formatMoney(
                          Number(row.supplier_amount) /
                            Number(row.quantity_base),
                        )}
                      </td>
                      <td className="p-3">{formatMoney(row.unit_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </WorkspaceShell>
  );
}

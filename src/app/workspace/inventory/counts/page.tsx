import { ClipboardCheck, ClipboardList } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE } from "@/lib/business-date";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { startCount } from "@/modules/inventory/actions";
import { countStatus, type InventoryCount } from "@/modules/inventory/counts";
import { inventoryMessage } from "@/modules/inventory/labels";
import {
  categoryLabels,
  loadCatalogReferences,
  productTitle,
  type Product,
} from "@/modules/inventory/queries";

const dateTime = new Intl.DateTimeFormat("ar-EG", {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function CountsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const [{ status }, permissions, references, counts, products] =
    await Promise.all([
      searchParams,
      grantedPermissions(supabase, employee),
      loadCatalogReferences(supabase),
      supabase
        .from("inventory_counts")
        .select("id, scope, status, note, started_at, closed_at, started_by")
        .order("started_at", { ascending: false })
        .limit(50)
        .returns<InventoryCount[]>(),
      supabase
        .from("products")
        .select("id, name, variant_label, category_id")
        .eq("active", true)
        .order("name")
        .returns<
          Pick<Product, "id" | "name" | "variant_label" | "category_id">[]
        >(),
    ]);
  const canCount = permissions.has("inventory.adjust");
  if (!canCount && employee.role !== "admin") redirect("/workspace/inventory");
  if (counts.error || products.error) throw new Error("Unable to load counts");
  const message = inventoryMessage(status);
  const names = categoryLabels(references.categories);
  const grouped = Map.groupBy(products.data ?? [], (product) =>
    product.category_id ? (names.get(product.category_id) ?? "") : "بدون تصنيف",
  );

  return (
    <WorkspaceShell
      title="الجرد"
      description="البيع بيكمل عادي أثناء الجرد، والنظام بيحسب اللي اتباع لحد لحظة العد. الفروق محتاجة اعتماد المدير."
      icon={ClipboardCheck}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace/inventory", label: "العودة للمخزون" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        {canCount && (
          <form
            action={startCount}
            className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-lg font-bold">جرد جديد</h2>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-bold">النوع</legend>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="scope"
                  value="partial"
                  defaultChecked
                  className="accent-primary"
                />
                جرد جزئي (أصناف أختارها)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="scope"
                  value="full"
                  className="accent-primary"
                />
                جرد كامل (كل الأصناف النشطة)
              </label>
            </fieldset>
            <label className="grid gap-1.5">
              <span className="text-sm font-bold">ملاحظة (اختياري)</span>
              <Input
                name="note"
                maxLength={500}
                placeholder="مثال: رف الكباسات"
              />
            </label>
            <fieldset className="grid max-h-80 gap-2 overflow-y-auto rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-bold">
                أصناف الجرد الجزئي
              </legend>
              {[...grouped].map(([group, entries]) => (
                <div key={group} className="grid gap-1">
                  <p className="text-xs font-bold text-muted-foreground">
                    {group}
                  </p>
                  {entries.map((product) => (
                    <label
                      key={product.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="products"
                        value={product.id}
                        className="size-4 accent-primary"
                      />
                      {productTitle(product)}
                    </label>
                  ))}
                </div>
              ))}
              {!products.data?.length && (
                <p className="text-sm text-muted-foreground">مفيش أصناف.</p>
              )}
            </fieldset>
            <SubmitButton pendingText="جاري البدء…">بدء الجرد</SubmitButton>
          </form>
        )}

        <section>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
            <ClipboardList aria-hidden className="size-5 text-primary" />
            عمليات الجرد
          </h2>
          <ul className="grid gap-3">
            {(counts.data ?? []).map((count) => (
              <li key={count.id}>
                <Link
                  href={`/workspace/inventory/counts/${count.id}`}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm hover:border-primary/40"
                >
                  <span className="font-bold">
                    {count.scope === "full" ? "جرد كامل" : "جرد جزئي"}
                  </span>
                  <Badge tone={countStatus[count.status].tone}>
                    {countStatus[count.status].label}
                  </Badge>
                  {count.note && (
                    <span className="text-sm text-muted-foreground">
                      {count.note}
                    </span>
                  )}
                  <span className="ms-auto text-sm text-muted-foreground">
                    {dateTime.format(new Date(count.started_at))}
                  </span>
                </Link>
              </li>
            ))}
            {!counts.data?.length && (
              <li className="text-muted-foreground">لسه مفيش جرد.</li>
            )}
          </ul>
        </section>
      </div>
    </WorkspaceShell>
  );
}

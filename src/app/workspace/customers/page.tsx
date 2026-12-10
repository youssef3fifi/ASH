import { ChevronLeft, UserPlus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { LiveSearch } from "@/components/live-search";
import { WorkspaceShell } from "@/components/workspace-shell";
import { customerReadCodes } from "@/modules/maintenance/access";
import type { Customer } from "@/modules/maintenance/queries";
import { customerSuggestions } from "@/modules/sales/actions";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    ...customerReadCodes,
  );
  const term = ((await searchParams).q ?? "").trim().slice(0, 60);
  const columns = "id, name, phone, notes, created_at";
  let customers: Customer[];
  if (term) {
    // Forgiving match (typos, أ/ا, ة/ه...) ranked by the database.
    const found = await supabase.rpc("search_customers", {
      term,
      max_rows: 50,
    });
    if (found.error) throw new Error("Unable to search customers");
    const ids = ((found.data ?? []) as { id: string }[]).map((row) => row.id);
    const { data, error } = ids.length
      ? await supabase
          .from("customers")
          .select(columns)
          .in("id", ids)
          .returns<Customer[]>()
      : { data: [], error: null };
    if (error) throw new Error("Unable to load customers");
    const byId = new Map((data ?? []).map((row) => [row.id, row]));
    customers = ids.flatMap((id) => byId.get(id) ?? []);
  } else {
    const { data, error } = await supabase
      .from("customers")
      .select(columns)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Customer[]>();
    if (error) throw new Error("Unable to load customers");
    customers = data ?? [];
  }
  const canAdd =
    permissions.has("customers.manage") ||
    permissions.has("sales.checkout") ||
    permissions.has("repairs.intake");

  return (
    <WorkspaceShell
      title="العملاء"
      description="ابحث بالاسم أو رقم الموبايل."
      actions={
        canAdd && (
          <Link
            href="/workspace/customers/new"
            className={buttonClass("primary")}
          >
            <UserPlus aria-hidden />
            عميل جديد
          </Link>
        )
      }
    >
      <LiveSearch
        initial={term}
        loadOptions={customerSuggestions}
        placeholder="اسم أو موبايل"
        label="بحث عن عميل"
        autoFocus
      />
      {customers.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش عملاء بالبحث ده.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
          {customers.map((customer) => (
            <li key={customer.id}>
              <Link
                href={`/workspace/customers/${customer.id}`}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-surface"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold">
                    {customer.name}
                  </span>
                  <span
                    dir="ltr"
                    className="block text-end text-sm text-muted-foreground"
                  >
                    {customer.phone}
                  </span>
                </span>
                <ChevronLeft
                  aria-hidden
                  className="size-5 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WorkspaceShell>
  );
}

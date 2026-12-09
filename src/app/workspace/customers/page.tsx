import { ChevronLeft, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspaceShell } from "@/components/workspace-shell";
import { customerReadCodes } from "@/modules/maintenance/access";
import type { Customer } from "@/modules/maintenance/queries";
import { normalizeDigits } from "@/modules/inventory/parse";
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
  let query = supabase
    .from("customers")
    .select("id, name, phone, notes, created_at");
  const digits = normalizeDigits(term).replace(/-/g, "");
  if (/^\+?\d{3,15}$/.test(digits)) query = query.like("phone", `%${digits}%`);
  else if (term)
    query = query.ilike("name", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Customer[]>();
  if (error) throw new Error("Unable to load customers");
  const customers = data ?? [];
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
      <form className="relative mb-4 max-w-xl" role="search">
        <Search
          aria-hidden
          className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          name="q"
          defaultValue={term}
          placeholder="اسم أو موبايل"
          aria-label="بحث عن عميل"
          className="ps-10"
        />
      </form>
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

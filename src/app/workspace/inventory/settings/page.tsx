import { FolderTree, Ruler, Settings2, Tags } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import {
  saveCategory,
  savePriceList,
  saveUnit,
} from "@/modules/inventory/actions";
import { inventoryMessage } from "@/modules/inventory/labels";
import {
  categoryLabels,
  loadCatalogReferences,
} from "@/modules/inventory/queries";

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Tags;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
        <Icon aria-hidden className="size-5 text-primary" />
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function InventorySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const [{ status }, permissions, references] = await Promise.all([
    searchParams,
    grantedPermissions(supabase, employee),
    loadCatalogReferences(supabase),
  ]);
  if (!permissions.has("inventory.manage")) redirect("/workspace/inventory");
  const message = inventoryMessage(status);
  const names = categoryLabels(references.categories);
  const sorted = [...references.categories].sort((a, b) =>
    (names.get(a.id) ?? "").localeCompare(names.get(b.id) ?? "", "ar"),
  );

  return (
    <WorkspaceShell
      title="التصنيفات والوحدات والأسعار"
      description="إعدادات الأصناف المشتركة."
      icon={Settings2}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace/inventory", label: "العودة للمخزون" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="التصنيفات" icon={FolderTree}>
          <form
            action={saveCategory}
            className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
          >
            <Input
              name="name"
              required
              maxLength={80}
              placeholder="اسم التصنيف"
              aria-label="اسم التصنيف"
            />
            <Select name="parent" aria-label="تحت تصنيف" defaultValue="">
              <option value="">تصنيف رئيسي</option>
              {sorted
                .filter((category) => category.active)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    تحت: {names.get(category.id)}
                  </option>
                ))}
            </Select>
            <SubmitButton>إضافة</SubmitButton>
          </form>
          <ul className="grid gap-2">
            {sorted.map((category) => (
              <li key={category.id}>
                <form
                  action={saveCategory}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2"
                >
                  <input type="hidden" name="id" value={category.id} />
                  <input
                    type="hidden"
                    name="parent"
                    value={category.parent_id ?? ""}
                  />
                  <input
                    type="hidden"
                    name="active"
                    value={category.active ? "false" : "true"}
                  />
                  <span className="flex-1 font-bold">
                    {names.get(category.id)}
                  </span>
                  {!category.active && <Badge tone="danger">موقوف</Badge>}
                  <input type="hidden" name="name" value={category.name} />
                  <SubmitButton
                    variant={category.active ? "danger" : "secondary"}
                    className="min-h-9 text-sm"
                    pendingText="…"
                  >
                    {category.active ? "إيقاف" : "تفعيل"}
                  </SubmitButton>
                </form>
              </li>
            ))}
            {!sorted.length && (
              <li className="text-sm text-muted-foreground">
                لسه مفيش تصنيفات.
              </li>
            )}
          </ul>
        </Card>

        <div className="grid gap-6">
          <Card title="قوائم الأسعار" icon={Tags}>
            <ul className="mb-4 grid gap-2">
              {references.priceLists.map((list) => (
                <li key={list.id}>
                  <form
                    action={savePriceList}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="id" value={list.id} />
                    <Input
                      name="name"
                      defaultValue={list.name}
                      required
                      maxLength={40}
                      className="min-h-10 flex-1"
                      aria-label="اسم القائمة"
                    />
                    <Select
                      name="active"
                      defaultValue={String(list.active)}
                      aria-label="الحالة"
                    >
                      <option value="true">نشطة</option>
                      <option value="false">موقوفة</option>
                    </Select>
                    <SubmitButton
                      variant="secondary"
                      className="min-h-10 text-sm"
                      pendingText="…"
                    >
                      حفظ
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
            <form action={savePriceList} className="flex gap-2">
              <Input
                name="name"
                required
                maxLength={40}
                placeholder="قائمة جديدة"
                className="min-h-11 flex-1"
                aria-label="قائمة جديدة"
              />
              <SubmitButton>إضافة</SubmitButton>
            </form>
          </Card>

          <Card title="وحدات القياس" icon={Ruler}>
            <ul className="mb-4 flex flex-wrap gap-2">
              {references.units.map((unit) => (
                <li key={unit.id}>
                  <Badge
                    tone={unit.fractional ? "info" : "neutral"}
                    className="px-3 py-1 text-sm"
                  >
                    {unit.name}
                    {unit.fractional ? " · تقبل كسور" : ""}
                  </Badge>
                </li>
              ))}
            </ul>
            <form
              action={saveUnit}
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
            >
              <Input
                name="name"
                required
                maxLength={30}
                placeholder="وحدة جديدة (مثال: كرتونة)"
                aria-label="وحدة جديدة"
              />
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  name="fractional"
                  className="size-4 accent-primary"
                />
                تقبل كسور
              </label>
              <SubmitButton>إضافة</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </WorkspaceShell>
  );
}

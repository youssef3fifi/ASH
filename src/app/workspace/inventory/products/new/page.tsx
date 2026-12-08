import { PackagePlus } from "lucide-react";
import { redirect } from "next/navigation";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { inventoryMessage } from "@/modules/inventory/labels";
import { ProductForm } from "@/modules/inventory/product-form";
import {
  categoryLabels,
  loadCatalogReferences,
} from "@/modules/inventory/queries";

export default async function NewProductPage({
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
  return (
    <WorkspaceShell
      title="صنف جديد"
      description="سجل الصنف وأسعاره. الرصيد بيتسجل بعد الحفظ من صفحة الصنف."
      icon={PackagePlus}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace/inventory", label: "العودة للمخزون" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <ProductForm
        units={references.units}
        priceLists={references.priceLists}
        categories={references.categories}
        categoryNames={categoryLabels(references.categories)}
      />
    </WorkspaceShell>
  );
}

import { ClipboardList } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { createPurchaseOrder } from "@/modules/purchasing/actions";
import { PurchaseOrderForm } from "@/modules/purchasing/purchase-forms";
import {
  loadPickerProducts,
  loadSuppliers,
} from "@/modules/purchasing/queries";
import { requirePurchasing } from "@/modules/purchasing/session";

export default async function NewPurchaseOrderPage() {
  const { supabase, user } = await requirePurchasing();
  const [{ suppliers }, products] = await Promise.all([
    loadSuppliers(supabase),
    loadPickerProducts(supabase),
  ]);
  return (
    <WorkspaceShell
      title="أمر شراء جديد"
      description="الأمر مبيدخلش مخزون ولا بيعمل مديونية. البضاعة بتدخل لما تسجل فاتورة الاستلام."
      icon={ClipboardList}
      user={user}
      back={{ href: "/workspace/purchasing/orders", label: "أوامر الشراء" }}
    >
      <PurchaseOrderForm
        action={createPurchaseOrder}
        suppliers={suppliers
          .filter((s) => s.active)
          .map((s) => ({ id: s.id, name: s.name }))}
        products={products}
      />
    </WorkspaceShell>
  );
}

import { KeyRound } from "lucide-react";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireAdministrator, roleLabels } from "@/lib/employee-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { RecoveryCodesForm } from "@/modules/auth/recovery-codes-form";

const count = new Intl.NumberFormat("ar-EG");

export default async function RecoveryCodesPage() {
  const { employee } = await requireAdministrator();
  const admin = createSupabaseAdminClient();
  const remaining = admin
    ? await admin.rpc("count_admin_recovery_codes", { admin_id: employee.id })
    : null;
  const unused = typeof remaining?.data === "number" ? remaining.data : null;
  return (
    <WorkspaceShell
      title="أكواد استرجاع المدير"
      description="لو نسيت كلمة المرور، استخدم كود من دول في صفحة استرجاع كلمة المرور بدل البريد."
      icon={KeyRound}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace", label: "العودة لمساحة العمل" }}
    >
      <div className="grid max-w-2xl gap-6">
        {unused !== null && (
          <StatusMessage tone={unused > 2 ? "info" : "error"}>
            {unused === 0
              ? "مفيش أكواد صالحة دلوقتي. أصدر أكواد جديدة واحفظها."
              : `فاضل ${count.format(unused)} كود صالح.`}
          </StatusMessage>
        )}
        <RecoveryCodesForm />
      </div>
    </WorkspaceShell>
  );
}

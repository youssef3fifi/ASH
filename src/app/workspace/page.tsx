import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { signOut } from "@/modules/auth/actions";

export default async function WorkspacePage() {
  const { employee } = await requireEmployee();
  return (
    <WorkspaceShell title={`أهلاً، ${employee.display_name}`}>
      <div className="flex flex-col items-start gap-4">
        <p>
          الدور الوظيفي <strong>{roleLabels[employee.role]}</strong>
        </p>
        {employee.role === "admin" && (
          <Link className="text-primary underline" href="/workspace/employees">
            إدارة الموظفين
          </Link>
        )}
        <Link className="text-primary underline" href="/update-password">
          تغيير كلمة المرور
        </Link>
        <form action={signOut}>
          <button className="text-primary underline">تسجيل الخروج</button>
        </form>
      </div>
    </WorkspaceShell>
  );
}

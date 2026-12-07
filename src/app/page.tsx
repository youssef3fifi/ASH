import { LogIn, MonitorSmartphone, ReceiptText, Wrench } from "lucide-react";
import { NavTile } from "@/components/nav-tile";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function HomePage() {
  if (process.env.NODE_ENV !== "development") {
    return (
      <WorkspaceShell
        title="نظام إدارة ASH"
        description="النظام الداخلي لموظفي المحل والورشة."
      >
        <div className="max-w-md">
          <NavTile
            href="/login"
            title="تسجيل دخول الموظفين"
            text="ادخل بحسابك عشان توصل لمساحة العمل."
            icon={LogIn}
          />
        </div>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      title="معاينة واجهات العمل"
      description="روابط التطوير المحلي فقط."
      icon={MonitorSmartphone}
    >
      <nav aria-label="واجهات المعاينة">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li>
            <NavTile
              href="/login"
              title="تسجيل دخول الموظفين"
              text="شاشة الدخول واسترجاع كلمة المرور."
              icon={LogIn}
            />
          </li>
          <li>
            <NavTile
              href="/preview/cashier"
              title="فتح وردية"
              text="بداية يوم الكاشير وعدّ الدرج."
              icon={ReceiptText}
              tone="bg-info-soft text-info"
            />
          </li>
          <li>
            <NavTile
              href="/preview/technician"
              title="طلبات الصيانة"
              text="شاشة الفني على الموبايل."
              icon={Wrench}
              tone="bg-accent-soft text-[#8a5a12]"
            />
          </li>
        </ul>
      </nav>
    </WorkspaceShell>
  );
import { redirect } from "next/navigation";
import { employeeSession } from "@/lib/employee-session";

// The root has no screen of its own: signed-in employees go to their
// workspace, everyone else to the login page.
export default async function HomePage() {
  const { employee } = await employeeSession();
  redirect(employee ? "/workspace" : "/login");
}

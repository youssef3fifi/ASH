import {
  BarChart3,
  LogIn,
  MonitorSmartphone,
  ReceiptText,
  Wrench,
} from "lucide-react";
import { NavTile } from "@/components/nav-tile";
import { WorkspaceShell } from "@/components/workspace-shell";

// Dev-only index of preview screens; the preview layout returns 404 outside development.
export default function PreviewIndexPage() {
  return (
    <WorkspaceShell
      title="معاينة واجهات العمل"
      description="روابط التطوير المحلي فقط."
      icon={MonitorSmartphone}
      standalone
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
              tone="bg-accent-soft text-accent-foreground"
            />
          </li>
          <li>
            <NavTile
              href="/preview/reports"
              title="لوحة المدير"
              text="الأرقام وجدول تقرير بأرقام تجريبية."
              icon={BarChart3}
              tone="bg-success-soft text-success"
            />
          </li>
        </ul>
      </nav>
    </WorkspaceShell>
  );
}

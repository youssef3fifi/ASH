import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function HomePage() {
  if (process.env.NODE_ENV !== "development") {
    return (
      <WorkspaceShell title="نظام إدارة ASH">
        <Link className="text-primary underline" href="/login">
          تسجيل دخول الموظفين
        </Link>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell title="معاينة واجهات العمل">
      <nav
        aria-label="واجهات المعاينة"
        className="flex max-w-lg flex-col gap-3"
      >
        <Link className="text-primary underline" href="/login">
          تسجيل دخول الموظفين
        </Link>
        <Link
          className="rounded-md border border-input bg-card px-4 py-3 font-bold text-primary focus-visible:outline-2 focus-visible:outline-ring"
          href="/preview/cashier"
        >
          فتح وردية
        </Link>
        <Link
          className="rounded-md border border-input bg-card px-4 py-3 font-bold text-primary focus-visible:outline-2 focus-visible:outline-ring"
          href="/preview/technician"
        >
          طلبات الصيانة
        </Link>
      </nav>
    </WorkspaceShell>
  );
}

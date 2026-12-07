import {
  CalendarDays,
  KeyRound,
  LayoutDashboard,
  UsersRound,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { NavTile } from "@/components/nav-tile";
import { Badge } from "@/components/ui/badge";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE, cairoBusinessDate } from "@/lib/business-date";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { roleTones } from "@/modules/employees/labels";
import { roleIcons } from "@/modules/employees/role-icon";

type Tile = {
  href: string;
  title: string;
  text: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone: string;
};

export default async function WorkspacePage() {
  const { employee } = await requireEmployee();
  const now = new Date();
  const today = new Intl.DateTimeFormat("ar-EG", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "full",
  }).format(now);
  const RoleIcon = roleIcons[employee.role];

  const tiles: Tile[] = [
    ...(employee.role === "admin"
      ? [
          {
            href: "/workspace/employees",
            title: "إدارة الموظفين",
            text: "إضافة الحسابات وإيقافها وضبط صلاحيات كل موظف.",
            icon: UsersRound,
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
    {
      href: "/update-password",
      title: "تغيير كلمة المرور",
      text: "حدّث كلمة المرور بتاعتك في أي وقت.",
      icon: KeyRound,
      tone: "bg-accent-soft text-[#8a5a12]",
    },
  ];

  return (
    <WorkspaceShell
      title={`أهلاً، ${employee.display_name}`}
      description="دي مساحة العمل بتاعتك."
      icon={LayoutDashboard}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
    >
      <section
        aria-label="بيانات الجلسة"
        className="mb-8 flex flex-wrap items-center gap-3"
      >
        <Badge tone={roleTones[employee.role]} className="px-3 py-1 text-sm">
          <RoleIcon aria-hidden />
          الدور الوظيفي <strong>{roleLabels[employee.role]}</strong>
        </Badge>
        <Badge className="px-3 py-1 text-sm">
          <CalendarDays aria-hidden />
          <time dateTime={cairoBusinessDate(now)}>{today}</time>
        </Badge>
      </section>
      <h2 className="mb-4 text-lg font-bold">الاختصارات</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map(({ href, title, text, icon: Icon, tone }) => (
          <li key={href}>
            <NavTile
              href={href}
              title={title}
              text={text}
              icon={Icon}
              tone={tone}
            />
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}

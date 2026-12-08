import {
  CalendarDays,
  CircleCheck,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  ShoppingCart,
  UsersRound,
  Warehouse,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { NavTile } from "@/components/nav-tile";
import { Badge } from "@/components/ui/badge";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE, cairoBusinessDate } from "@/lib/business-date";
import {
  requireEmployee,
  roleLabels,
  type EmployeeRole,
} from "@/lib/employee-session";
import {
  permissionGroup,
  permissionGroupLabels,
  permissionLabels,
  roleTones,
} from "@/modules/employees/labels";
import { roleIcons } from "@/modules/employees/role-icon";

const count = new Intl.NumberFormat("ar-EG");

type Tile = {
  href: string;
  title: string;
  text: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone: string;
};

export default async function WorkspacePage() {
  const { supabase, employee } = await requireEmployee();
  const [permissions, overrides] = await Promise.all([
    supabase
      .from("permissions")
      .select("code, default_roles")
      .order("code")
      .returns<{ code: string; default_roles: EmployeeRole[] }[]>(),
    supabase
      .from("employee_permission_overrides")
      .select("permission_code, allowed")
      .eq("employee_id", employee.id)
      .returns<{ permission_code: string; allowed: boolean }[]>(),
  ]);
  const granted = (permissions.data ?? []).filter((permission) => {
    const override = overrides.data?.find(
      (entry) => entry.permission_code === permission.code,
    );
    return override
      ? override.allowed
      : permission.default_roles.includes(employee.role);
  });
  const grantedGroups = Map.groupBy(granted, (permission) =>
    permissionGroup(permission.code),
  );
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
          {
            href: "/workspace/recovery-codes",
            title: "أكواد الاسترجاع",
            text: "أكواد تسترجع بيها حسابك لو نسيت كلمة المرور من غير بريد.",
            icon: ShieldCheck,
            tone: "bg-success-soft text-success",
          },
        ]
      : []),
    {
      href: "/workspace/inventory",
      title: "المخزون والأصناف",
      text: "الأصناف والأسعار والأرصدة والجرد وطباعة الباركود.",
      icon: Warehouse,
      tone: "bg-info-soft text-info",
    },
    ...(granted.some((permission) => permission.code === "purchasing.manage")
      ? [
          {
            href: "/workspace/purchasing",
            title: "المشتريات والموردين",
            text: "فواتير الشراء واستلام البضاعة ومديونيات الموردين والمرتجعات.",
            icon: ShoppingCart,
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

      {!permissions.error && !overrides.error && (
        <section
          aria-labelledby="my-permissions"
          className="mt-10 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2
              id="my-permissions"
              className="flex items-center gap-2 text-lg font-bold"
            >
              <ShieldCheck aria-hidden className="size-5 text-primary" />
              صلاحياتك الحالية
            </h2>
            <span className="text-sm text-muted-foreground">
              {count.format(granted.length)} صلاحية · يحددها المدير
            </span>
          </div>
          {granted.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[...grantedGroups].map(([group, entries]) => (
                <div key={group} className="grid content-start gap-2">
                  <h3 className="text-sm font-bold text-muted-foreground">
                    {permissionGroupLabels[group] ?? group}
                  </h3>
                  <ul className="grid gap-1.5">
                    {entries.map((permission) => (
                      <li
                        key={permission.code}
                        className="flex items-center gap-2 text-sm"
                      >
                        <CircleCheck
                          aria-hidden
                          className="size-4 shrink-0 text-success"
                        />
                        {permissionLabels[permission.code] ?? permission.code}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">
              مفيش صلاحيات مفعّلة لحسابك دلوقتي. تواصل مع المدير.
            </p>
          )}
        </section>
      )}
    </WorkspaceShell>
  );
}

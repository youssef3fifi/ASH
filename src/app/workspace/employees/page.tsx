import {
  Ban,
  ChevronDown,
  CircleCheck,
  CircleX,
  KeyRound,
  Mail,
  Save,
  ShieldCheck,
  UserPlus,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { Field } from "@/components/auth-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage, type StatusTone } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  requireAdministrator,
  roleLabels,
  type EmployeeRole,
} from "@/lib/employee-session";
import {
  changeEmployeePermission,
  changeEmployeeStatus,
  createEmployee,
} from "@/modules/employees/actions";
import {
  permissionGroup,
  permissionGroupLabels,
  permissionLabels,
  roleTones,
} from "@/modules/employees/labels";
import { roleIcons } from "@/modules/employees/role-icon";

type Employee = {
  id: string;
  display_name: string;
  role: EmployeeRole;
  active: boolean;
};
type Permission = { code: string; default_roles: EmployeeRole[] };
type Override = {
  employee_id: string;
  permission_code: string;
  allowed: boolean;
};

const messages: Record<string, { text: string; tone: StatusTone }> = {
  saved: { text: "تم الحفظ.", tone: "success" },
  invalid: { text: "راجع البيانات وحاول مرة ثانية.", tone: "error" },
  failed: {
    text: "تعذر حفظ التغيير. راجع البيانات وحاول مرة ثانية.",
    tone: "error",
  },
  unavailable: { text: "إنشاء الحسابات غير متاح حالياً.", tone: "info" },
};

const count = new Intl.NumberFormat("ar-EG");

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee: admin } = await requireAdministrator();
  const [{ status }, employees, permissions, overrides] = await Promise.all([
    searchParams,
    supabase
      .from("employees")
      .select("id, display_name, role, active")
      .order("display_name")
      .returns<Employee[]>(),
    supabase
      .from("permissions")
      .select("code, default_roles")
      .order("code")
      .returns<Permission[]>(),
    supabase
      .from("employee_permission_overrides")
      .select("employee_id, permission_code, allowed")
      .returns<Override[]>(),
  ]);
  if (employees.error || permissions.error || overrides.error) {
    throw new Error("Unable to load employee administration");
  }
  const message =
    status && Object.hasOwn(messages, status) ? messages[status] : undefined;

  const staff = employees.data ?? [];
  const groups = Map.groupBy(permissions.data ?? [], (permission) =>
    permissionGroup(permission.code),
  );
  const stats: {
    label: string;
    value: number;
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    tone: string;
  }[] = [
    {
      label: "كل الموظفين",
      value: staff.length,
      icon: UsersRound,
      tone: "bg-primary-soft text-primary",
    },
    {
      label: "حسابات نشطة",
      value: staff.filter((entry) => entry.active).length,
      icon: UserRoundCheck,
      tone: "bg-success-soft text-success",
    },
    {
      label: "حسابات موقوفة",
      value: staff.filter((entry) => !entry.active).length,
      icon: UserRoundX,
      tone: "bg-destructive-soft text-destructive",
    },
  ];

  return (
    <WorkspaceShell
      title="إدارة الموظفين"
      description="أضف حسابات الكاشير والفنيين وحدد صلاحيات كل واحد."
      icon={UsersRound}
      user={{ name: admin.display_name, role: roleLabels[admin.role] }}
      back={{ href: "/workspace", label: "العودة لمساحة العمل" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}

      <dl className="mb-8 grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div
            key={label}
            className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm"
          >
            <span
              aria-hidden
              className={`inline-flex size-12 items-center justify-center rounded-2xl ${tone}`}
            >
              <Icon className="size-6" />
            </span>
            <div>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-extrabold">{count.format(value)}</dd>
            </div>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <form
          action={createEmployee}
          className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-6"
        >
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <span
              aria-hidden
              className="inline-flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"
            >
              <UserPlus className="size-5" />
            </span>
            إضافة موظف
          </h2>
          <Field label="اسم الموظف" icon={UserRound}>
            <Input name="name" className="pr-10" required maxLength={120} />
          </Field>
          <Field label="البريد الإلكتروني" icon={Mail}>
            <Input
              name="email"
              type="email"
              dir="ltr"
              className="pr-10"
              placeholder="name@example.com"
              required
              maxLength={254}
            />
          </Field>
          <Field
            label="كلمة المرور الأولية"
            icon={KeyRound}
            hint="١٢ حرف على الأقل. الموظف يقدر يغيرها بعد أول دخول."
          >
            <Input
              name="password"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              className="pr-10"
              required
              minLength={12}
              maxLength={128}
            />
          </Field>
          <label className="grid gap-1.5">
            <span className="text-sm font-bold">الدور الوظيفي</span>
            <Select name="role" className="min-h-12 w-full">
              <option value="cashier">الكاشير</option>
              <option value="technician">الفني</option>
            </Select>
          </label>
          <button className={buttonClass("primary", "min-h-12")}>
            <UserPlus aria-hidden />
            إنشاء الحساب
          </button>
        </form>

        <section aria-labelledby="staff-heading">
          <h2 id="staff-heading" className="mb-4 text-lg font-bold">
            الموظفين ({count.format(staff.length)})
          </h2>
          <ul className="grid gap-4">
            {staff.map((employee) => {
              const RoleIcon = roleIcons[employee.role];
              const own = (overrides.data ?? []).filter(
                (entry) => entry.employee_id === employee.id,
              );
              return (
                <li
                  key={employee.id}
                  className={`rounded-2xl border bg-card shadow-sm ${
                    employee.active
                      ? "border-border"
                      : "border-destructive/20 bg-destructive-soft/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-4 p-4">
                    <Avatar
                      name={employee.display_name}
                      className={employee.active ? undefined : "grayscale"}
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-bold">
                        {employee.display_name}
                      </h3>
                      <p className="mt-1 flex flex-wrap gap-2">
                        <Badge tone={roleTones[employee.role]}>
                          <RoleIcon aria-hidden />
                          {roleLabels[employee.role]}
                        </Badge>
                        {employee.active ? (
                          <Badge tone="success">
                            <CircleCheck aria-hidden />
                            نشط
                          </Badge>
                        ) : (
                          <Badge tone="danger">
                            <Ban aria-hidden />
                            موقوف
                          </Badge>
                        )}
                      </p>
                    </div>
                    {employee.role !== "admin" && (
                      <form action={changeEmployeeStatus}>
                        <input
                          type="hidden"
                          name="employee"
                          value={employee.id}
                        />
                        <input
                          type="hidden"
                          name="active"
                          value={String(!employee.active)}
                        />
                        <button
                          className={buttonClass(
                            employee.active ? "danger" : "secondary",
                            "min-h-10 text-sm",
                          )}
                        >
                          {employee.active ? (
                            <UserRoundX aria-hidden />
                          ) : (
                            <UserRoundCheck aria-hidden />
                          )}
                          {employee.active
                            ? "إيقاف الحساب"
                            : "إعادة تفعيل الحساب"}
                        </button>
                      </form>
                    )}
                  </div>
                  {employee.role !== "admin" && (
                    <details className="group border-t border-border">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-bold text-primary hover:bg-primary-soft/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                        <ShieldCheck aria-hidden className="size-5" />
                        صلاحيات الموظف
                        {own.length > 0 && (
                          <Badge tone="accent">
                            {count.format(own.length)} مخصصة
                          </Badge>
                        )}
                        <ChevronDown
                          aria-hidden
                          className="ms-auto size-5 transition group-open:rotate-180"
                        />
                      </summary>
                      <div className="grid gap-5 px-4 pb-4">
                        {[...groups].map(([group, entries]) => (
                          <fieldset key={group}>
                            <legend className="mb-2 text-xs font-bold tracking-wide text-muted-foreground">
                              {permissionGroupLabels[group] ?? group}
                            </legend>
                            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                              {entries.map((permission) => {
                                const label =
                                  permissionLabels[permission.code] ??
                                  permission.code;
                                const override = own.find(
                                  (entry) =>
                                    entry.permission_code === permission.code,
                                );
                                const inherited =
                                  permission.default_roles.includes(
                                    employee.role,
                                  );
                                const allowed = override
                                  ? override.allowed
                                  : inherited;
                                return (
                                  <li key={permission.code}>
                                    <form
                                      action={changeEmployeePermission}
                                      className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-card px-3 py-2.5"
                                    >
                                      <input
                                        type="hidden"
                                        name="employee"
                                        value={employee.id}
                                      />
                                      <input
                                        type="hidden"
                                        name="permission"
                                        value={permission.code}
                                      />
                                      {allowed ? (
                                        <CircleCheck
                                          aria-label="مسموح"
                                          className="size-5 shrink-0 text-success"
                                        />
                                      ) : (
                                        <CircleX
                                          aria-label="ممنوع"
                                          className="size-5 shrink-0 text-muted-foreground"
                                        />
                                      )}
                                      <label className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                                        <span className="min-w-40 flex-1 text-sm font-semibold">
                                          {label}
                                        </span>
                                        <Select
                                          name="allowed"
                                          className={`min-h-10 text-sm ${
                                            override
                                              ? "border-accent bg-accent-soft/50"
                                              : ""
                                          }`}
                                          defaultValue={
                                            override
                                              ? String(override.allowed)
                                              : "default"
                                          }
                                        >
                                          <option value="default">
                                            {inherited
                                              ? "حسب الدور · مسموح"
                                              : "حسب الدور · ممنوع"}
                                          </option>
                                          <option value="true">
                                            سماح للموظف
                                          </option>
                                          <option value="false">
                                            منع للموظف
                                          </option>
                                        </Select>
                                      </label>
                                      <button
                                        className={buttonClass(
                                          "secondary",
                                          "min-h-10 px-3 text-sm",
                                        )}
                                      >
                                        <Save aria-hidden />
                                        حفظ الصلاحية
                                      </button>
                                    </form>
                                  </li>
                                );
                              })}
                            </ul>
                          </fieldset>
                        ))}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </WorkspaceShell>
  );
}

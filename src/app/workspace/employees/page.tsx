import {
  Ban,
  ChevronDown,
  HandCoins,
  CircleCheck,
  KeyRound,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserPlus,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { Field } from "@/components/auth-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
  resetEmployeePassword,
  createEmployee,
} from "@/modules/employees/actions";
import {
  permissionGroup,
  permissionGroupLabels,
  permissionLabels,
  roleTones,
} from "@/modules/employees/labels";
import { PermissionRow } from "@/modules/employees/permission-row";
import { roleIcons } from "@/modules/employees/role-icon";
import { StatusToggle } from "@/modules/employees/status-toggle";
import { passwordMessages } from "@/lib/password-policy";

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
  unavailable: { text: "إدارة الحسابات غير متاحة حالياً.", tone: "info" },
  "password-reset": {
    text: "تم تعيين كلمة المرور المؤقتة وخروج الموظف من كل الأجهزة. بلّغه بيها، وهيغيرها أول ما يدخل.",
    tone: "success",
  },
  "password-short": { text: passwordMessages.short, tone: "error" },
  "password-long": { text: passwordMessages.long, tone: "error" },
};

const count = new Intl.NumberFormat("ar-EG");

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAdministrator();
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
  return (
    <WorkspaceShell
      title="الموظفين"
      icon={UsersRound}
      actions={
        <Link
          href="/workspace/employees/commissions"
          className={buttonClass("secondary")}
        >
          <HandCoins aria-hidden />
          العمولة
        </Link>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}

      <div className="grid max-w-3xl gap-6">
        <MoreDetails title="+ إضافة موظف جديد" open={staff.length <= 1}>
          <form action={createEmployee} className="grid gap-4 sm:grid-cols-2">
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
              id="new-password"
              label="كلمة المرور الأولية"
              icon={KeyRound}
              hint="١٢ حرف على الأقل. الموظف بيغيرها أول ما يدخل."
            >
              <PasswordInput
                id="new-password"
                name="password"
                dir="ltr"
                autoComplete="new-password"
                className="pr-10"
                required
                minLength={12}
                enforcePolicy
                allowGenerate
              />
            </Field>
            <label className="grid gap-1.5">
              <span className="text-sm font-bold">الدور الوظيفي</span>
              <Select name="role" className="min-h-12 w-full">
                <option value="cashier">الكاشير</option>
                <option value="technician">الفني</option>
              </Select>
            </label>
            <SubmitButton
              className="min-h-12 sm:col-span-2 sm:justify-self-start"
              pendingText="جاري الإنشاء…"
            >
              <UserPlus aria-hidden />
              إنشاء الحساب
            </SubmitButton>
          </form>
        </MoreDetails>

        <section aria-labelledby="staff-heading">
          <h2 id="staff-heading" className="sr-only">
            الموظفين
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
                      <StatusToggle
                        action={changeEmployeeStatus}
                        employeeId={employee.id}
                        name={employee.display_name}
                        active={employee.active}
                      />
                    )}
                  </div>
                  <details className="group border-t border-border">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-bold text-primary hover:bg-primary-soft/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                      <ShieldCheck aria-hidden className="size-5" />
                      الصلاحيات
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
                              return (
                                <li key={permission.code}>
                                  <PermissionRow
                                    action={changeEmployeePermission}
                                    employeeId={employee.id}
                                    code={permission.code}
                                    label={label}
                                    inherited={permission.default_roles.includes(
                                      employee.role,
                                    )}
                                    initial={
                                      override
                                        ? override.allowed
                                          ? "true"
                                          : "false"
                                        : "default"
                                    }
                                  />
                                </li>
                              );
                            })}
                          </ul>
                        </fieldset>
                      ))}
                    </div>
                  </details>
                  {employee.role !== "admin" && employee.active && (
                    <details className="group border-t border-border">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-bold text-primary hover:bg-primary-soft/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                        <LockKeyhole aria-hidden className="size-5" />
                        نسي كلمة المرور؟
                        <ChevronDown
                          aria-hidden
                          className="ms-auto size-5 transition group-open:rotate-180"
                        />
                      </summary>
                      <form
                        action={resetEmployeePassword}
                        className="grid gap-3 px-4 pb-4"
                      >
                        <input
                          type="hidden"
                          name="employee"
                          value={employee.id}
                        />
                        <Field
                          id={`reset-${employee.id}`}
                          label="كلمة مرور مؤقتة"
                          icon={KeyRound}
                          hint="الموظف هيخرج من كل الأجهزة، ولازم يغيرها أول ما يدخل."
                        >
                          <PasswordInput
                            id={`reset-${employee.id}`}
                            name="password"
                            dir="ltr"
                            autoComplete="new-password"
                            className="pr-10"
                            required
                            minLength={12}
                            enforcePolicy
                            allowGenerate
                          />
                        </Field>
                        <SubmitButton
                          className="min-h-11 w-fit"
                          pendingText="جاري التعيين…"
                        >
                          <LockKeyhole aria-hidden />
                          تعيين كلمة المرور المؤقتة
                        </SubmitButton>
                      </form>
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

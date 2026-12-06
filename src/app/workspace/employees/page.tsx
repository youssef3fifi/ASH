import Link from "next/link";
import { submitClass } from "@/components/auth-form";
import { Input } from "@/components/ui/input";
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
import { permissionLabels } from "@/modules/employees/labels";

type Employee = {
  id: string;
  display_name: string;
  role: EmployeeRole;
  active: boolean;
};
type Permission = { code: string; default_roles: EmployeeRole[] };

const selectClass = "rounded-md border border-input bg-card px-3 py-2";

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
      .returns<
        { employee_id: string; permission_code: string; allowed: boolean }[]
      >(),
  ]);
  if (employees.error || permissions.error || overrides.error) {
    throw new Error("Unable to load employee administration");
  }
  const message =
    status === "saved"
      ? "تم الحفظ."
      : status === "invalid"
        ? "راجع البيانات وحاول مرة ثانية."
        : status === "failed"
          ? "تعذر حفظ التغيير. راجع البيانات وحاول مرة ثانية."
          : status === "unavailable"
            ? "إنشاء الحسابات غير متاح حالياً."
            : undefined;

  return (
    <WorkspaceShell title="إدارة الموظفين">
      <Link className="text-primary underline" href="/workspace">
        العودة لمساحة العمل
      </Link>
      {message && (
        <p className="mt-4" role="status">
          {message}
        </p>
      )}
      <form
        action={createEmployee}
        className="my-6 grid max-w-lg gap-3 rounded-lg border border-input bg-card p-4"
      >
        <h2 className="font-bold">إضافة موظف</h2>
        <label className="grid gap-1">
          اسم الموظف <Input name="name" required maxLength={120} />
        </label>
        <label className="grid gap-1">
          البريد الإلكتروني{" "}
          <Input name="email" type="email" dir="ltr" required maxLength={254} />
        </label>
        <label className="grid gap-1">
          كلمة المرور الأولية
          <Input
            name="password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
          />
        </label>
        <label className="grid gap-1">
          الدور الوظيفي
          <select name="role" className={selectClass}>
            <option value="cashier">الكاشير</option>
            <option value="technician">الفني</option>
          </select>
        </label>
        <button className={submitClass}>إنشاء الحساب</button>
      </form>
      <ul className="grid gap-4">
        {employees.data?.map((employee) => (
          <li
            key={employee.id}
            className="grid gap-3 rounded-lg border border-input bg-card p-4"
          >
            <h2 className="font-bold">{employee.display_name}</h2>
            <p>
              {roleLabels[employee.role]} · {employee.active ? "نشط" : "موقوف"}
            </p>
            {employee.role !== "admin" && (
              <>
                <form action={changeEmployeeStatus}>
                  <input type="hidden" name="employee" value={employee.id} />
                  <input
                    type="hidden"
                    name="active"
                    value={String(!employee.active)}
                  />
                  <button className="text-primary underline">
                    {employee.active ? "إيقاف الحساب" : "إعادة تفعيل الحساب"}
                  </button>
                </form>
                <details>
                  <summary className="cursor-pointer">صلاحيات الموظف</summary>
                  <ul className="mt-3 grid gap-2">
                    {permissions.data?.map((permission) => {
                      const label =
                        permissionLabels[permission.code] ?? permission.code;
                      const override = overrides.data?.find(
                        (entry) =>
                          entry.employee_id === employee.id &&
                          entry.permission_code === permission.code,
                      );
                      const inherited = permission.default_roles.includes(
                        employee.role,
                      );
                      return (
                        <li key={permission.code}>
                          <form
                            action={changeEmployeePermission}
                            className="flex flex-wrap items-center gap-2"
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
                            <label className="flex flex-wrap items-center gap-2">
                              {label}
                              <select
                                name="allowed"
                                className={selectClass}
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
                                <option value="true">سماح للموظف</option>
                                <option value="false">منع للموظف</option>
                              </select>
                            </label>
                            <button className="text-primary underline">
                              حفظ الصلاحية
                            </button>
                          </form>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              </>
            )}
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}

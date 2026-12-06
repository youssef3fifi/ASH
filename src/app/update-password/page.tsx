import { AuthForm } from "@/components/auth-form";
import { Input } from "@/components/ui/input";
import { requireEmployee } from "@/lib/employee-session";
import { updatePassword } from "@/modules/auth/actions";

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireEmployee();
  const { status } = await searchParams;
  return (
    <AuthForm
      action={updatePassword}
      title="تغيير كلمة المرور"
      submit="حفظ كلمة المرور"
      message={
        status === "invalid"
          ? "تعذر حفظ كلمة المرور. استخدم كلمة مرور جديدة من ١٢ حرف على الأقل."
          : undefined
      }
    >
      <label className="grid gap-2">
        كلمة المرور الجديدة
        <Input
          name="password"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
      </label>
    </AuthForm>
  );
}

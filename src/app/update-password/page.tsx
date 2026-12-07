import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { AuthForm, Field } from "@/components/auth-form";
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
      icon={ShieldCheck}
      title="تغيير كلمة المرور"
      description="اختار كلمة مرور قوية ومتستخدمهاش في أي مكان تاني."
      submit="حفظ كلمة المرور"
      message={
        status === "invalid"
          ? {
              text: "تعذر حفظ كلمة المرور. استخدم كلمة مرور جديدة من ١٢ حرف على الأقل.",
              tone: "error",
            }
          : undefined
      }
      footer={
        <Link
          className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
          href="/workspace"
        >
          <ArrowRight aria-hidden className="size-4" />
          العودة لمساحة العمل
        </Link>
      }
    >
      <Field
        id="password"
        label="كلمة المرور الجديدة"
        icon={LockKeyhole}
        hint="١٢ حرف على الأقل."
      >
        <PasswordInput
          id="password"
          name="password"
          dir="ltr"
          autoComplete="new-password"
          className="pr-10"
          minLength={12}
          maxLength={128}
          required
        />
      </Field>
    </AuthForm>
  );
}

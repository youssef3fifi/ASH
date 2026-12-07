import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AuthForm, Field } from "@/components/auth-form";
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
        label="كلمة المرور الجديدة"
        icon={LockKeyhole}
        hint="١٢ حرف على الأقل."
      >
        <Input
          name="password"
          type="password"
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

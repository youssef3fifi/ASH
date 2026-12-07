import { ArrowRight, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { AuthForm, Field } from "@/components/auth-form";
import type { StatusTone } from "@/components/ui/status-message";
import { requireEmployee } from "@/lib/employee-session";
import { passwordMessages } from "@/lib/password-policy";
import { updatePassword } from "@/modules/auth/actions";
import { isRecentRecovery } from "@/modules/auth/recovery-session";

const messages: Record<string, { text: string; tone: StatusTone }> = {
  required: {
    text: "المدير عيّن لك كلمة مرور مؤقتة. اكتبها في خانة كلمة المرور الحالية واختار كلمة مرور جديدة قبل ما تكمل.",
    tone: "info",
  },
  invalid: {
    text: "تعذر حفظ كلمة المرور. حاول مرة ثانية.",
    tone: "error",
  },
  current: {
    text: "كلمة المرور الحالية غير صحيحة. لو نسيتها، اطلب رابط استرجاع من صفحة الدخول.",
    tone: "error",
  },
  same: {
    text: "كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.",
    tone: "error",
  },
  weak: {
    text: "كلمة المرور دي ضعيفة أو منتشرة. اختار كلمة مرور تانية.",
    tone: "error",
  },
  "password-short": { text: passwordMessages.short, tone: "error" },
  "password-long": { text: passwordMessages.long, tone: "error" },
};

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireEmployee(false, {
    allowPendingPasswordChange: true,
  });
  const { status } = await searchParams;
  const { data } = await supabase.auth.getClaims();
  const recovery = data ? isRecentRecovery(data.claims) : false;
  return (
    <AuthForm
      action={updatePassword}
      icon={ShieldCheck}
      title="تغيير كلمة المرور"
      description="اختار كلمة مرور قوية ومتستخدمهاش في أي مكان تاني."
      submit="حفظ كلمة المرور"
      message={
        status && Object.hasOwn(messages, status) ? messages[status] : undefined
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
      {!recovery && (
        <Field
          id="current-password"
          label="كلمة المرور الحالية"
          icon={KeyRound}
        >
          <PasswordInput
            id="current-password"
            name="current_password"
            dir="ltr"
            autoComplete="current-password"
            className="pr-10"
            maxLength={256}
            required
          />
        </Field>
      )}
      <Field
        id="password"
        label="كلمة المرور الجديدة"
        icon={LockKeyhole}
        hint="من ١٢ لـ ٧٢ حرف إنجليزي (الحرف العربي بحرفين)."
      >
        <PasswordInput
          id="password"
          name="password"
          dir="ltr"
          autoComplete="new-password"
          className="pr-10"
          minLength={12}
          enforcePolicy
          required
        />
      </Field>
    </AuthForm>
  );
}

import { ArrowRight, KeyRound, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { AuthForm, Field } from "@/components/auth-form";
import { PasswordInput } from "@/components/password-input";
import { Input } from "@/components/ui/input";
import type { StatusTone } from "@/components/ui/status-message";
import { passwordMessages } from "@/lib/password-policy";
import { recoverWithCode } from "@/modules/auth/actions";

const messages: Record<string, { text: string; tone: StatusTone }> = {
  invalid: {
    text: "البريد أو كود الاسترجاع غير صحيح، أو الكود اتستخدم قبل كده.",
    tone: "error",
  },
  failed: {
    text: "الكود اتستخدم بس كلمة المرور متغيرتش. جرّب كود تاني.",
    tone: "error",
  },
  unavailable: {
    text: "الاسترجاع بالكود غير متاح حالياً.",
    tone: "info",
  },
  "password-short": { text: passwordMessages.short, tone: "error" },
  "password-long": { text: passwordMessages.long, tone: "error" },
};

export default async function RecoverPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  return (
    <AuthForm
      action={recoverWithCode}
      icon={KeyRound}
      title="استرجاع حساب المدير"
      description="استخدم واحد من أكواد الاسترجاع اللي اتطبعت لك. كل كود يشتغل مرة واحدة."
      submit="تغيير كلمة المرور"
      message={
        status && Object.hasOwn(messages, status) ? messages[status] : undefined
      }
      footer={
        <>
          <p className="mb-4 rounded-lg border border-border bg-primary-soft/40 px-3.5 py-3 text-start font-semibold">
            الكاشير والفني: اطلب من المدير يعيّن لك كلمة مرور مؤقتة من صفحة
            الموظفين.
          </p>
          <Link
            className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
            href="/login"
          >
            <ArrowRight aria-hidden className="size-4" />
            العودة لتسجيل الدخول
          </Link>
        </>
      }
    >
      <Field label="البريد الإلكتروني" icon={Mail}>
        <Input
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          placeholder="name@example.com"
          className="pr-10"
          maxLength={254}
          required
        />
      </Field>
      <Field label="كود الاسترجاع" icon={KeyRound}>
        <Input
          name="code"
          dir="ltr"
          autoComplete="one-time-code"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          className="pr-10 font-mono uppercase"
          maxLength={40}
          required
        />
      </Field>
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

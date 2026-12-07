import { KeyRound, LockKeyhole, LogIn, Mail } from "lucide-react";
import Link from "next/link";
import { PasswordInput } from "@/components/password-input";
import { AuthForm, Field } from "@/components/auth-form";
import type { StatusTone } from "@/components/ui/status-message";
import { Input } from "@/components/ui/input";
import { signIn } from "@/modules/auth/actions";

const messages: Record<string, { text: string; tone: StatusTone }> = {
  invalid: {
    text: "تعذر تسجيل الدخول. راجع بياناتك أو تواصل مع المدير.",
    tone: "error",
  },
  updated: {
    text: "تم تغيير كلمة المرور. سجل الدخول من جديد.",
    tone: "success",
  },
  signout: { text: "تعذر إنهاء الجلسة. حاول مرة أخرى.", tone: "error" },
  unavailable: {
    text: "تسجيل الدخول غير متاح حالياً. تواصل مع المدير.",
    tone: "info",
  },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  return (
    <AuthForm
      action={signIn}
      icon={LogIn}
      title="تسجيل دخول الموظفين"
      description="ادخل ببريدك وكلمة المرور اللي اداهالك المدير."
      submit="تسجيل الدخول"
      message={
        status && Object.hasOwn(messages, status) ? messages[status] : undefined
      }
      footer={
        <Link
          className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
          href="/recover"
        >
          <KeyRound aria-hidden className="size-4" />
          نسيت كلمة المرور؟
        </Link>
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
      <Field id="password" label="كلمة المرور" icon={LockKeyhole}>
        <PasswordInput
          id="password"
          name="password"
          dir="ltr"
          autoComplete="current-password"
          className="pr-10"
          maxLength={256}
          required
        />
      </Field>
    </AuthForm>
  );
}

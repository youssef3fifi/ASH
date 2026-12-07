import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { Input } from "@/components/ui/input";
import { signIn } from "@/modules/auth/actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const message =
    status === "invalid"
      ? "تعذر تسجيل الدخول. راجع بياناتك أو تواصل مع المدير."
      : status === "updated"
        ? "تم تغيير كلمة المرور. سجل الدخول من جديد."
        : status === "signout"
          ? "تعذر إنهاء الجلسة. حاول مرة أخرى."
          : status === "unavailable"
            ? "تسجيل الدخول غير متاح حالياً. تواصل مع المدير."
            : undefined;
  return (
    <AuthForm
      action={signIn}
      title="تسجيل دخول الموظفين"
      submit="تسجيل الدخول"
      message={message}
      footer={
        <Link className="text-primary underline" href="/recover">
          نسيت كلمة المرور؟
        </Link>
      }
    >
      <label className="grid gap-2">
        البريد الإلكتروني
        <Input
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          maxLength={254}
          required
        />
      </label>
      <label className="grid gap-2">
        كلمة المرور
        <Input
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          maxLength={256}
          required
        />
      </label>
    </AuthForm>
  );
}

import { ArrowRight, KeyRound, Mail, MailQuestion } from "lucide-react";
import Link from "next/link";
import { AuthForm, Field } from "@/components/auth-form";
import type { StatusTone } from "@/components/ui/status-message";
import { Input } from "@/components/ui/input";
import { requestRecovery } from "@/modules/auth/actions";

const messages: Record<string, { text: string; tone: StatusTone }> = {
  sent: {
    text: "لو البريد مرتبط بحساب، هيوصلك رابط الاسترجاع. افتحه من نفس المتصفح.",
    tone: "success",
  },
  invalid: { text: "اكتب بريد إلكتروني صحيح.", tone: "error" },
  expired: { text: "رابط الاسترجاع غير صالح. اطلب رابط جديد.", tone: "error" },
  browser: {
    text: "اطلب رابط استرجاع جديد وافتحه في نفس المتصفح اللي طلبت منه الرابط.",
    tone: "info",
  },
  "rate-limited": {
    text: "تم الوصول لحد رسائل الاسترجاع. استنى شوية قبل ما تطلب رابط جديد.",
    tone: "info",
  },
  unavailable: {
    text: "استرجاع كلمة المرور غير متاح حالياً. تواصل مع المدير.",
    tone: "info",
  },
};

export default async function RecoverPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  return (
    <AuthForm
      action={requestRecovery}
      icon={MailQuestion}
      title="استرجاع كلمة المرور"
      description="لو بريدك شغال، هنبعتلك رابط تغير بيه كلمة المرور."
      submit="إرسال رابط الاسترجاع"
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
            className="mb-3 flex items-center gap-1.5 font-bold text-primary hover:underline"
            href="/recover/code"
          >
            <KeyRound aria-hidden className="size-4" />
            المدير: استرجع حسابك بكود الاسترجاع
          </Link>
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
          autoComplete="email"
          placeholder="name@example.com"
          className="pr-10"
          maxLength={254}
          required
        />
      </Field>
    </AuthForm>
  );
}

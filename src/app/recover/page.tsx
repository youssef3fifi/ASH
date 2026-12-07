import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { Input } from "@/components/ui/input";
import { requestRecovery } from "@/modules/auth/actions";

export default async function RecoverPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const message =
    status === "sent"
      ? "لو البريد مرتبط بحساب، هيوصلك رابط الاسترجاع. افتحه من نفس المتصفح."
      : status === "invalid"
        ? "اكتب بريد إلكتروني صحيح."
        : status === "expired"
          ? "رابط الاسترجاع غير صالح. اطلب رابط جديد."
          : status === "browser"
            ? "اطلب رابط استرجاع جديد وافتحه في نفس المتصفح اللي طلبت منه الرابط."
            : status === "rate-limited"
              ? "تم الوصول لحد رسائل الاسترجاع. استنى شوية قبل ما تطلب رابط جديد."
              : status === "unavailable"
                ? "استرجاع كلمة المرور غير متاح حالياً. تواصل مع المدير."
                : undefined;
  return (
    <AuthForm
      action={requestRecovery}
      title="استرجاع كلمة المرور"
      submit="إرسال رابط الاسترجاع"
      message={message}
      footer={
        <Link className="text-primary underline" href="/login">
          العودة لتسجيل الدخول
        </Link>
      }
    >
      <label className="grid gap-2">
        البريد الإلكتروني
        <Input
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          maxLength={254}
          required
        />
      </label>
    </AuthForm>
  );
}

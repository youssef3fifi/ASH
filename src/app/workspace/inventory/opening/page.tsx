import { Download, FileSpreadsheet, PackageOpen, Upload } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { importOpeningStock } from "@/modules/inventory/actions";
import {
  inventoryMessage,
  inventoryMessages,
} from "@/modules/inventory/labels";

const rowProblems: Record<string, string> = {
  header:
    "مش لاقي عناوين الأعمدة. لازم يكون فيه «الكمية» و«التكلفة» و«الاسم» أو «الكود».",
  name: "اسم الصنف أو الكود ناقص أو غير صحيح.",
  unit: "الوحدة مش معروفة. استخدم اسم وحدة من الإعدادات (قطعة، متر، لفة…).",
  quantity: "الكمية لازم تكون رقم أكبر من صفر.",
  cost: "التكلفة لازم تكون رقم.",
  price: "سعر أو حد أدنى غير صحيح.",
  category: "التصنيف مش موجود. أضفه من الإعدادات الأول.",
  large: "الملف أكبر من ٢٠٠٠ صف.",
};

export default async function OpeningStockPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; row?: string; problem?: string }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const [params, permissions] = await Promise.all([
    searchParams,
    grantedPermissions(supabase, employee),
  ]);
  if (!permissions.has("inventory.manage")) redirect("/workspace/inventory");
  const message =
    params.status === "import-row"
      ? {
          tone: "error" as const,
          text: `الملف اترفض كله ومحدش اتسجل. صف ${/^\d+$/.test(params.row ?? "") ? params.row : "؟"}: ${
            rowProblems[params.problem ?? ""] ??
            inventoryMessages[params.problem ?? ""]?.text ??
            "بيانات غير صحيحة."
          }`,
        }
      : inventoryMessage(params.status);

  return (
    <WorkspaceShell
      title="رصيد أول المدة"
      description="البضاعة اللي كانت في المحل قبل ما نبدأ النظام."
      icon={PackageOpen}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-2xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <PackageOpen aria-hidden className="size-5 text-primary" />
            صنف صنف
          </h2>
          <ol className="grid list-decimal gap-2 ps-5 text-sm">
            <li>أضف الصنف من «صنف جديد» بأسعاره.</li>
            <li>
              من صفحة الصنف افتح «تعديل الرصيد» ثم «تسجيل رصيد أول المدة».
            </li>
            <li>
              اكتب الكمية وتكلفة الوحدة. اللفة بتتسجل لفة، والنظام يحولها أمتار.
            </li>
          </ol>
          <Link
            href="/workspace/inventory/products/new"
            className={buttonClass("secondary", "mt-4")}
          >
            صنف جديد
          </Link>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <FileSpreadsheet aria-hidden className="size-5 text-primary" />
            من ملف Excel
          </h2>
          <ol className="mb-4 grid list-decimal gap-2 ps-5 text-sm">
            <li>نزّل النموذج واملاه في Excel، كل صف صنف.</li>
            <li>احفظه وارفعه هنا.</li>
          </ol>
          <MoreDetails title="قواعد الملف" className="mb-4">
            <ul className="grid list-disc gap-2 ps-5 text-sm">
              <li>
                لو كود الصنف موجود بيتسجل له الرصيد بس. لو مش موجود بيتعمل صنف
                جديد بالاسم والوحدة والأسعار.
              </li>
              <li>
                التكلفة لكل وحدة من الوحدة المكتوبة. الأسعار للوحدة الأساسية.
              </li>
              <li>أي صف غلط بيرفض الملف كله، عشان ميتسجلش نص الرصيد.</li>
            </ul>
          </MoreDetails>
          <a
            href="/workspace/inventory/opening/template"
            className={buttonClass("secondary", "mb-4")}
          >
            <Download aria-hidden />
            تنزيل النموذج
          </a>
          <form action={importOpeningStock} className="grid gap-3">
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <input
              type="file"
              name="file"
              required
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="rounded-lg border border-input bg-background p-3 text-sm"
            />
            <SubmitButton
              pendingText="جاري الاستيراد…"
              className="justify-self-start"
            >
              <Upload aria-hidden />
              استيراد
            </SubmitButton>
          </form>
        </section>
      </div>
    </WorkspaceShell>
  );
}

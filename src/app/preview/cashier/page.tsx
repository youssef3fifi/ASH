import { CalendarDays, Wallet } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE, cairoBusinessDate } from "@/lib/business-date";
import { OpeningBalancePreview } from "@/modules/shifts/opening-balance-preview";

export default function CashierPreviewPage() {
  const now = new Date();
  const displayDate = new Intl.DateTimeFormat("ar-EG", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "long",
  }).format(now);

  return (
    <WorkspaceShell title="فتح وردية" icon={Wallet} standalone>
      <section
        aria-label="رصيد بداية الوردية"
        className="max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
      >
        <div className="flex items-center gap-2 border-b border-border bg-surface/60 px-5 py-3 text-sm text-muted-foreground sm:px-7">
          <CalendarDays aria-hidden className="size-4" />
          <time dateTime={cairoBusinessDate(now)}>{displayDate}</time>
        </div>
        <div className="p-5 sm:p-7">
          <p className="mb-5 text-muted-foreground">
            عدّ الفلوس الموجودة في الدرج المشترك واكتب المبلغ بالجنيه المصري.
          </p>
          <OpeningBalancePreview />
        </div>
      </section>
    </WorkspaceShell>
  );
}

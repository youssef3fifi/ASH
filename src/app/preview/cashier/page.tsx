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
    <WorkspaceShell title="فتح وردية">
      <section
        aria-label="رصيد بداية الوردية"
        className="max-w-lg rounded-xl border border-primary/15 bg-card p-5 sm:p-7"
      >
        <time
          dateTime={cairoBusinessDate(now)}
          className="mb-1 block text-sm text-muted-foreground"
        >
          {displayDate}
        </time>
        <p className="mb-5 text-muted-foreground">
          عدّ الفلوس الموجودة في الدرج المشترك واكتب المبلغ بالجنيه المصري.
        </p>
        <OpeningBalancePreview />
      </section>
    </WorkspaceShell>
  );
}

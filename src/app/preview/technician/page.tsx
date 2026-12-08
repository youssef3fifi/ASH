import { ClipboardCheck, Wrench } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function TechnicianPreviewPage() {
  return (
    <WorkspaceShell title="طلبات الصيانة" icon={Wrench} standalone>
      <div className="flex max-w-lg flex-col items-center gap-4 rounded-2xl border border-dashed border-primary/30 bg-card px-5 py-12 text-center text-muted-foreground">
        <span
          aria-hidden
          className="inline-flex size-16 items-center justify-center rounded-full bg-primary-soft text-primary"
        >
          <ClipboardCheck className="size-8" />
        </span>
        <p className="font-semibold">مفيش طلبات صيانة متسندة ليك دلوقتي</p>
      </div>
    </WorkspaceShell>
  );
}

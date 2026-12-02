import { WorkspaceShell } from "@/components/workspace-shell";

export default function TechnicianPreviewPage() {
  return (
    <WorkspaceShell title="طلبات الصيانة">
      <div className="max-w-lg rounded-xl border border-primary/15 bg-card px-5 py-8 text-muted-foreground">
        <p>مفيش طلبات صيانة متسندة ليك دلوقتي</p>
      </div>
    </WorkspaceShell>
  );
}

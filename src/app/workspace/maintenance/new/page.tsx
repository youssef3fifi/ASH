import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { maintenanceMessage } from "@/modules/maintenance/labels";
import { NewJobForm } from "@/modules/maintenance/new-job-form";
import {
  loadFees,
  loadStaff,
  technicians,
} from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function NewJobPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; status?: string }>;
}) {
  const { supabase } = await requireAnyPermission("repairs.intake");
  const query = await searchParams;
  const [fees, staff] = await Promise.all([
    loadFees(supabase),
    loadStaff(supabase),
  ]);
  const message = maintenanceMessage(query.status);
  return (
    <WorkspaceShell
      title="طلب صيانة جديد"
      description="جهاز بييجي المحل، أو زيارة في بيت العميل."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <NewJobForm
        initialKind={query.kind === "home" ? "home" : "workshop"}
        fees={{
          workshop: Number(fees.workshop_inspection_fee),
          home: Number(fees.home_inspection_fee),
        }}
        technicians={technicians(staff).map(({ id, display_name }) => ({
          id,
          display_name,
        }))}
        operationKey={crypto.randomUUID()}
      />
    </WorkspaceShell>
  );
}

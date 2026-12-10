import {
  BarChart3,
  Boxes,
  ChevronLeft,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { openReports } from "@/modules/reports/access";
import {
  reportGroupLabels,
  reportGroups,
  type ReportGroup,
} from "@/modules/reports/definitions";

export const metadata = { title: "التقارير" };

const groupIcons: Record<ReportGroup, LucideIcon> = {
  sales: BarChart3,
  stock: Boxes,
  service: Wrench,
  money: Wallet,
};

/** Every report the employee may open, grouped like the shop's work. */
export default async function ReportsPage() {
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  const allowed = openReports(permissions);
  if (allowed.length === 0) redirect("/workspace");

  return (
    <WorkspaceShell
      title="التقارير"
      description="اختار التقرير، وبعدين الفترة. كل تقرير ينزل Excel أو يتطبع."
      icon={BarChart3}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {reportGroups.map((group) => {
          const entries = allowed.filter((entry) => entry.group === group);
          if (entries.length === 0) return null;
          const Icon = groupIcons[group];
          return (
            <section key={group} aria-labelledby={`group-${group}`}>
              <h2
                id={`group-${group}`}
                className="mb-3 flex items-center gap-2 text-lg font-bold"
              >
                <Icon aria-hidden className="size-5 text-primary" />
                {reportGroupLabels[group]}
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                {entries.map((entry) => (
                  <li key={entry.key}>
                    <Link
                      href={`/workspace/reports/${entry.key}`}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface"
                    >
                      <span>
                        <span className="block font-bold">{entry.title}</span>
                        <span className="block text-sm text-muted-foreground">
                          {entry.description}
                        </span>
                      </span>
                      <ChevronLeft
                        aria-hidden
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </WorkspaceShell>
  );
}

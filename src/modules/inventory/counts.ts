export type InventoryCount = {
  id: string;
  scope: "full" | "partial";
  status: "open" | "approved" | "cancelled";
  note: string | null;
  started_at: string;
  closed_at: string | null;
  started_by: string;
};

export const countStatus = {
  open: { label: "مفتوح", tone: "info" },
  approved: { label: "معتمد", tone: "success" },
  cancelled: { label: "ملغي", tone: "neutral" },
} as const;

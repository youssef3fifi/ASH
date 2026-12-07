import { Crown, ReceiptText, Wrench } from "lucide-react";
import type { EmployeeRole } from "@/lib/employee-session";

export const roleIcons = {
  admin: Crown,
  cashier: ReceiptText,
  technician: Wrench,
} satisfies Record<EmployeeRole, unknown>;

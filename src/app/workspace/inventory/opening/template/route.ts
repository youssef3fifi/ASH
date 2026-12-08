import { employeeSession } from "@/lib/employee-session";
import { loadCatalogReferences } from "@/modules/inventory/queries";

/** Opening stock template as UTF-8 CSV, which Excel opens with Arabic intact. */
export async function GET() {
  const { supabase, employee } = await employeeSession();
  if (!supabase || !employee)
    return new Response("Unauthorized", { status: 401 });
  const { priceLists } = await loadCatalogReferences(supabase);
  const header = [
    "الكود",
    "الاسم",
    "التصنيف",
    "الوحدة",
    "الكمية",
    "التكلفة",
    ...priceLists
      .filter((list) => list.active)
      .map((list) => `سعر ${list.name}`),
    "الحد الأدنى",
  ];
  return new Response(`﻿${header.join(",")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ash-opening-stock.csv"',
      "Cache-Control": "no-store",
    },
  });
}

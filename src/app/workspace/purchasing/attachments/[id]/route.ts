import { NextResponse } from "next/server";
import { employeeSession } from "@/lib/employee-session";
import { isUuid } from "@/modules/inventory/parse";

/**
 * Opens a private purchase attachment. Row-level security on the attachment
 * row and on storage limits this to purchasing employees; the signed link
 * lives one minute.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase, employee } = await employeeSession();
  if (!supabase || !employee) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 });
  const { data } = await supabase
    .from("purchase_attachments")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle<{ storage_path: string }>();
  if (!data) return new NextResponse("Not found", { status: 404 });
  const signed = await supabase.storage
    .from("purchase-attachments")
    .createSignedUrl(data.storage_path, 60);
  if (signed.error || !signed.data) {
    return new NextResponse("Not found", { status: 404 });
  }
  return NextResponse.redirect(signed.data.signedUrl, {
    headers: { "Cache-Control": "no-store" },
  });
}
